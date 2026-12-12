/** All user-facing copy lives here so it can be translated later. */
export const t = {
  appName: 'Maths AI Bridge',
  tagline: 'Solve maths the way you normally do — on paper. Take a picture. We help you understand every step, spot your mistakes and make sure you can solve the next one yourself.',
  nav: { home: 'Home', learn: 'Learn', exams: 'Exams', tutor: 'Tutor', check: 'Check Work', progress: 'Progress' },
  credits: (n: number) => `${n} credit${n === 1 ? '' : 's'}`,
  auth: {
    loginTitle: 'Welcome back',
    registerTitle: 'Create your account',
    name: 'Your name',
    email: 'Email or username',
    password: 'Password',
    classLevel: 'Your class',
    comingSoon: 'coming soon',
    login: 'Log in',
    register: 'Create account',
    noAccount: "Don't have an account?",
    haveAccount: 'Already have an account?',
    freeCredits: 'You get free credits when you join.',
    logout: 'Log out',
    forgot: 'Forgot your password? Ask your teacher or the Maths AI Bridge admin to reset it.',
  },
  errors: {
    generic: 'Something went wrong. Please try again.',
    retry: 'Try again',
    photo: "Couldn't read your photo. Try better lighting and hold your phone steady.",
  },
  status: { weak: 'Needs work', developing: 'Developing', strong: 'Strong', untested: 'Not tested' },
}
