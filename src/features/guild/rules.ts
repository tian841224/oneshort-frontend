export function isGuildName(name: string) {
  return name.trim() !== '' && Array.from(name).length <= 64;
}

export function isDescription(description: string) {
  return Array.from(description.trim()).length <= 2000;
}

export function isGuildPassword(password: string, keepPassword: boolean) {
  return (keepPassword || password !== '') && Array.from(password).length <= 20;
}
