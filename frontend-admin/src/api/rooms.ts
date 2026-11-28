import client from './client'

export const listRooms = () => client.get('/admin/rooms')
export const createRoom = (data: object) => client.post('/admin/rooms', data)
export const updateRoom = (id: string, data: object) => client.patch(`/admin/rooms/${id}`, data)
export const deleteRoom = (id: string) => client.delete(`/admin/rooms/${id}`)
