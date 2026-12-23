// Replace with an authenticated adapter after the Flask contract is agreed.
export const billingService = {
  async read() {
    return null
  },
  async execute() {
    throw new Error('Billing is not connected.')
  },
}
export const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value / 100)
export const date = (value) =>
  new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export const time = (value) =>
  date(value) +
  ' · ' +
  new Date(value).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })
export const cycles = ['Monthly', 'Quarterly', 'Yearly']
