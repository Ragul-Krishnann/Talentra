import api from '../../lib/api'

export const billingService = {
  async read(scope) {
    const { data } = await api.get('/billing/' + scope)
    return data.data
  },
  async execute(scope, command, key) {
    const { data } = await api.post('/billing/' + scope + '/actions', command, {
      headers: { 'Idempotency-Key': key },
    })
    if (data.profile) {
      const p = data.profile
      const text = [p.name, p.role, p.location, p.experience, p.skills.join(', ')].join('\n')
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'talentra-profile-' + p.id + '.txt'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    }
    return data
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
