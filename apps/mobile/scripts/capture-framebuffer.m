// Reads the screen of a booted simulator from the framebuffer CoreSimulator shares, for
// `capture-screen.ts`, which compiles this into a library and calls it. It takes milliseconds
// where `simctl io screenshot` takes most of a second. CoreSimulator is private to Xcode: a
// version without what this uses makes `framebuffer_open` fail, and the run goes on with simctl.
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
#import <dlfcn.h>
#import <objc/message.h>

static NSString *const kCoreSimulator =
    @"/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator";

static id display;

static id get(id target, NSString *name) {
  SEL selector = NSSelectorFromString(name);

  return [target respondsToSelector:selector]
      ? ((id(*)(id, SEL))objc_msgSend)(target, selector)
      : nil;
}

static id getOrError(id target, NSString *name) {
  SEL selector = NSSelectorFromString(name);

  return [target respondsToSelector:selector]
      ? ((id(*)(id, SEL, NSError **))objc_msgSend)(target, selector, NULL)
      : nil;
}

static IOSurfaceRef surfaceOf(id source) {
  return (__bridge IOSurfaceRef)get(source, @"framebufferSurface");
}

/** Connects to the simulator's screen; false when it cannot be read. */
bool framebuffer_open(const char *udid, const char *developerDir) {
  @autoreleasepool {
    if (!dlopen(kCoreSimulator.fileSystemRepresentation, RTLD_NOW)) return false;

    Class contexts = NSClassFromString(@"SimServiceContext");
    SEL shared = NSSelectorFromString(@"sharedServiceContextForDeveloperDir:error:");

    if (![contexts respondsToSelector:shared]) return false;

    id context = ((id(*)(id, SEL, id, NSError **))objc_msgSend)(
        contexts, shared, @(developerDir), NULL);
    id devices = get(getOrError(context, @"defaultDeviceSetWithError:"), @"devices");
    size_t largest = 0;

    for (id device in devices) {
      if (![[get(device, @"UDID") UUIDString] isEqualToString:@(udid)]) continue;

      // The device's own screen is the largest of the displays it has.
      for (id port in get(get(device, @"io"), @"ioPorts")) {
        id descriptor = get(port, @"descriptor");
        IOSurfaceRef surface = surfaceOf(descriptor);
        size_t area = surface ? IOSurfaceGetWidth(surface) * IOSurfaceGetHeight(surface) : 0;

        if (area > largest) {
          largest = area;
          display = descriptor;
        }
      }
    }

    return display != nil;
  }
}

uint32_t framebuffer_width(void) {
  @autoreleasepool {
    IOSurfaceRef surface = surfaceOf(display);

    return surface ? (uint32_t)IOSurfaceGetWidth(surface) : 0;
  }
}

uint32_t framebuffer_height(void) {
  @autoreleasepool {
    IOSurfaceRef surface = surfaceOf(display);

    return surface ? (uint32_t)IOSurfaceGetHeight(surface) : 0;
  }
}

/** Changes whenever something is drawn. */
double framebuffer_version(void) {
  @autoreleasepool {
    IOSurfaceRef surface = surfaceOf(display);

    // Whole numbers up to 2^53 are exact: the seed in the low 32 bits, the surface above it.
    return surface
        ? (double)(((uint64_t)(IOSurfaceGetID(surface) & 0x1FFFFF) << 32) | IOSurfaceGetSeed(surface))
        : 0;
  }
}

/** Copies every `step`th pixel of the rows from `top` down into `out` as RGB; false when it does not fit. */
bool framebuffer_read(uint8_t *out, uint32_t capacity, uint32_t step, uint32_t top) {
  @autoreleasepool {
    IOSurfaceRef surface = surfaceOf(display);

    if (!surface || IOSurfaceGetPixelFormat(surface) != 'BGRA') return false;

    size_t width = IOSurfaceGetWidth(surface) / step;
    size_t height = (IOSurfaceGetHeight(surface) - top) / step;

    if (width * height * 3 > capacity) return false;
    if (IOSurfaceLock(surface, kIOSurfaceLockReadOnly, NULL) != kIOReturnSuccess) return false;

    const uint8_t *base = IOSurfaceGetBaseAddress(surface);
    size_t bytesPerRow = IOSurfaceGetBytesPerRow(surface);

    for (size_t y = 0; y < height; y++) {
      const uint8_t *pixel = base + (top + y * step) * bytesPerRow;

      for (size_t x = 0; x < width; x++, pixel += 4 * step, out += 3) {
        out[0] = pixel[2];
        out[1] = pixel[1];
        out[2] = pixel[0];
      }
    }

    IOSurfaceUnlock(surface, kIOSurfaceLockReadOnly, NULL);

    return true;
  }
}
