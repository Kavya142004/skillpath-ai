import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { DevicesCard } from '../components/DevicesCard'

test('makes a QR code with the address of the computer', () => {
  render(<DevicesCard host="localhost" />)
  expect(screen.queryByTitle(/QR code/)).toBeNull()
  fireEvent.change(screen.getByLabelText(/IP address/), { target: { value: '192.168.1.20' } })
  expect(screen.getByText('https://192.168.1.20:8404')).toBeInTheDocument()
  expect(screen.getByTitle(/QR code/)).toBeInTheDocument()
})

test('uses its own address when it is already in the network', () => {
  render(<DevicesCard host="192.168.1.20" />)
  expect(screen.queryByLabelText(/IP address/)).toBeNull()
  expect(screen.getByText(location.origin)).toBeInTheDocument()
})
