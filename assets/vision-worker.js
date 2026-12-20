// CPU inference must not share the UI thread with the map and dock.
importScripts('tf.min.js','vision.js')
const ready = (async () => {
  await tf.setBackend('cpu')
  const {bytes,weightSpecs,modelTopology,refs}=self.liNet
  const data=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))
  const net=await tf.loadLayersModel(tf.io.fromMemory({modelTopology,weightSpecs,weightData:data.buffer}))
  const model=tf.model({inputs:net.inputs,outputs:net.getLayer('conv_pw_13_relu').output})
  postMessage({refs})
  return model
})()
onmessage=async({data:{id,src}})=>{
  let image
  try {
    const model=await ready
    const response=await fetch(src)
    if(!response.ok)throw Error('image')
    image=await createImageBitmap(await response.blob())
    const canvas=new OffscreenCanvas(224,224)
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0,224,224)
    const pixels=ctx.getImageData(0,0,224,224)
    const vector=tf.tidy(()=>{
      const input=tf.browser.fromPixels(pixels).toFloat().div(127.5).sub(1).expandDims()
      const z=model.predict(input).mean([1,2])
      return Array.from(z.div(z.norm().maximum(.0001)).dataSync())
    })
    postMessage({id,vector})
  }catch{postMessage({id,error:true})}
  finally{image?.close()}
}
