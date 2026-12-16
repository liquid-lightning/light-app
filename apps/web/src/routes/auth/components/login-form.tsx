import { zodResolver } from '@hookform/resolvers/zod'
import { delay } from 'es-toolkit'
import { useForm } from 'react-hook-form'
import { Trans } from 'react-i18next'
import { z } from 'zod/mini'

import { showError } from '@/core/errors/feedback'
import { reportError } from '@/core/errors/report'
import { logger } from '@/core/logging'
import { useTranslate } from '@/localization/utils'
import { cn } from '@/theme/utils'
import { UiButton } from '@/ui/UiButton/base'
import ControlledUiInput from '@/ui/UiInput/controlled'

export function LoginForm({ className, ...props }: React.ComponentProps<'form'>) {
  const { translate } = useTranslate()
  const {
    control,
    formState: { isSubmitting },

    handleSubmit,
  } = useForm({
    defaultValues: {
      email: '',
      password: '',
    },
    resolver: zodResolver(
      z.object({
        email: z.email({ error: translate('Invalid email') }),
        password: z.string().check(
          z.minLength(6, {
            error: translate('Password must be at least 6 characters'),
          }),
          z.maxLength(100, {
            error: translate('Password must be at most 100 characters'),
          }),
        ),
      }),
    ),
  })

  const submit = async () => {
    try {
      // Demo stand-in for the real sign-in request.
      await delay(2_000)
      logger.info('Login form submitted')
    } catch (error) {
      // This interaction owns both decisions for its failure.
      reportError(error, { module: 'auth' })
      showError()
    }
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      className={cn('flex flex-col gap-6', className)}
      {...props}
    >
      <div className='flex flex-col items-center gap-2 text-center'>
        <h1 className='text-2xl font-bold'>{translate('Login to your account')}</h1>
        <p className='text-muted-foreground text-sm text-balance'>
          {translate('Enter your email below to login to your account')}
        </p>
      </div>
      <div className='grid gap-6'>
        <div className='grid gap-3'>
          <ControlledUiInput
            control={control}
            name='email'
            label={translate('Email')}
            placeholder='m@example.com'
            disabled={isSubmitting}
          />
        </div>
        <div className='grid gap-3'>
          <ControlledUiInput
            control={control}
            name='password'
            label={translate('Password')}
            type='password'
            placeholder={translate('Your password')}
            disabled={isSubmitting}
          />
        </div>
        <UiButton type='submit' className='w-full' disabled={isSubmitting}>
          {translate('Login')}
        </UiButton>
        <div className='after:border-border relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t'>
          <span className='bg-background text-muted-foreground relative z-10 px-2'>
            {translate('Or continue with')}
          </span>
        </div>
        <UiButton variant='outline' className='w-full'>
          <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>
            <path
              d='M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'
              fill='currentColor'
            />
          </svg>
          {translate('Login with GitHub')}
        </UiButton>
      </div>
      <div className='text-center text-sm'>
        <Trans
          i18nKey="Don't have an account? <a>Sign up</a>"
          components={{
            a: <a href='#' className='underline underline-offset-4' />,
          }}
        />
      </div>
    </form>
  )
}
