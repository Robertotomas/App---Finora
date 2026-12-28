/**
 * Nome a mostrar para o agregado: o escolhido pelo utilizador ou, por defeito, os nomes de quem lá está
 * ("Roberto & Ana" / "Roberto"). Os agregados antigos têm "X's Household" gravado, que também conta como defeito.
 */
export function householdDisplayName(name: string | null | undefined, members: { firstName: string }[]): string {
  const custom = (name ?? '').trim()
  if (custom && !custom.endsWith("'s Household")) return custom
  return members
    .map((m) => m.firstName.trim().split(/\s+/)[0])
    .filter(Boolean)
    .join(' & ')
}
