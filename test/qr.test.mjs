import test from 'node:test'
import assert from 'node:assert/strict'
import qr from '../assets/qrcode.js'
import jsQR from '../assets/jsQR.js'
import roomId from '../assets/room-scanner.js'

const base = 'https://school.example/li7/'
test('QR всех 14 помещений читаются локально', () => {
  for (let id=1; id<=14; id++) {
    const code = qr(0,'M')
    code.addData(base+'?room='+id)
    code.make()
    const size = code.getModuleCount()
    const width = (size+8)*5
    const rgba = new Uint8ClampedArray(width*width*4).fill(255)
    for (let y=0; y<size*5; y++) {
      for (let x=0; x<size*5; x++) {
        if (!code.isDark(Math.floor(y/5),Math.floor(x/5))) continue
        const offset = ((y+20)*width+x+20)*4
        rgba.fill(0,offset,offset+3)
      }
    }
    const result = jsQR(rgba,width,width)
    assert.equal(roomId(result.data,base+'index.html',14),id)
  }
})
test('Сканер принимает старые демо-коды и отклоняет посторонние ссылки и неверные номера', () => {
  assert.equal(roomId('https://nash-licey-kzn7-files.cometsheep128.chatgpt.site/li7/?room=5',base,14),5)
  for(const raw of ['https://other.example/?room=2','3',base+'?room=0',base+'?room=15',
    base+'?room=2.5',base+'?room=1&room=2',base+'other?room=4','']) {
    assert.equal(roomId(raw,base,14),0)
  }
})
