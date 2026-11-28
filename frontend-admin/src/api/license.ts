import client from './client'

export const getLicense = () => client.get('/admin/license')
export const setLicense = (license_key: string) =>
  client.post('/admin/license', { license_key })
