import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { install, isInstalled, useInstallOffer } from '../lib/install'
import { Button, Card, Input } from './ui'

const HTTPS_PORT = 8404 // the same as in docker-compose.yml

/** "localhost" means "this device", so a phone needs the address of the computer in the network. */
export function DevicesCard({ host = location.hostname }: { host?: string }) {
  const [computer, setComputer] = useState('')
  const offer = useInstallOffer()
  const isLocal = host === 'localhost' || host === '127.0.0.1'
  const isAddress = /^\d{1,3}(\.\d{1,3}){3}$/.test(computer.trim())
  const typed = isAddress ? `https://${computer.trim()}:${HTTPS_PORT}` : ''
  const address = isLocal ? typed : location.origin
  return (
    <Card title="Phone, tablet and other devices">
      <div className="space-y-4">
        {isLocal && (
          <Input
            label="IP address of this computer"
            placeholder="192.168.1.20"
            inputMode="decimal"
            hint="Windows: ipconfig. Mac: ipconfig getifaddr en0. Linux: hostname -I. Both devices must use the same Wi-Fi."
            value={computer}
            onChange={(event) => setComputer(event.target.value)}
          />
        )}
        {address && (
          <div className="flex flex-wrap items-center gap-4">
            <span className="rounded-control bg-white p-3">
              <QRCodeSVG value={address} size={132} title={`QR code for ${address}`} />
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <p>Scan the code with the camera of your phone or open</p>
              <p className="mt-1 break-all font-semibold">{address}</p>
              {isLocal && (
                <p className="mt-2 text-sm text-muted">
                  The first time, the phone warns about the certificate, because your computer made
                  it itself. Choose "Advanced" and continue.
                </p>
              )}
            </div>
          </div>
        )}
        <div className="border-t border-line pt-4">
          {isInstalled() ? (
            <p>The app is installed on this device.</p>
          ) : offer ? (
            <Button onClick={install}>Install on this device</Button>
          ) : (
            <p className="text-sm text-muted">
              To install it like an app, use the browser menu: "Install app" in Chrome and Edge,
              "Add to Home Screen" on iPhone and iPad.
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
