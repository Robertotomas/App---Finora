/** Regras da palavra-passe — iguais às do servidor (Register/Reset/ChangePasswordRequest). */
export function passwordRules(password: string) {
  return {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
  }
}

export function isPasswordValid(password: string): boolean {
  return Object.values(passwordRules(password)).every(Boolean)
}
