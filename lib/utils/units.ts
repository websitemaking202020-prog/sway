// Unit conversion utilities

export type Unit = 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'

export type UnitCategory = 'weight' | 'volume' | 'count'

// Get the category of a unit
export function getUnitCategory(unit: Unit): UnitCategory {
  if (unit === 'kg' || unit === 'g') return 'weight'
  if (unit === 'L' || unit === 'ml') return 'volume'
  return 'count'
}

// Check if two units are compatible (can be converted)
export function unitsCompatible(unit1: Unit, unit2: Unit): boolean {
  return getUnitCategory(unit1) === getUnitCategory(unit2)
}

// Convert quantity to base unit (g for weight, ml for volume, pieces/packs stay as is)
export function convertToBaseUnit(quantity: number, unit: Unit): number {
  switch (unit) {
    case 'kg':
      return quantity * 1000
    case 'g':
      return quantity
    case 'L':
      return quantity * 1000
    case 'ml':
      return quantity
    case 'pieces':
    case 'packs':
      return quantity
    default:
      return quantity
  }
}

// Convert from base unit to target unit
export function convertFromBaseUnit(quantity: number, unit: Unit): number {
  switch (unit) {
    case 'kg':
      return quantity / 1000
    case 'g':
      return quantity
    case 'L':
      return quantity / 1000
    case 'ml':
      return quantity
    case 'pieces':
    case 'packs':
      return quantity
    default:
      return quantity
  }
}

// Convert between any two compatible units
export function convertUnits(
  quantity: number,
  fromUnit: Unit,
  toUnit: Unit
): number | null {
  if (!unitsCompatible(fromUnit, toUnit)) {
    return null
  }

  const baseQuantity = convertToBaseUnit(quantity, fromUnit)
  return convertFromBaseUnit(baseQuantity, toUnit)
}

// Format quantity with unit for display
export function formatQuantity(quantity: number, unit: Unit): string {
  // Round to 2 decimal places for display
  const rounded = Math.round(quantity * 100) / 100
  return `${rounded} ${unit}`
}

// Format currency (Indonesian Rupiah)
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

// Format currency without symbol
export function formatCurrencyValue(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}
