// One image at a time. Never send camera frames over the network.
importScripts('jsQR.js')
onmessage = ({data: {data, width, height}}) => {
  try {
    postMessage(jsQR(data, width, height)?.data || '')
  } catch {
    postMessage('')
  }
}
