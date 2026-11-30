// jpeg-js ships types for its index only; saiki imports the decoder alone so the encoder isn't bundled.
declare module 'jpeg-js/lib/decoder.js' {
  const decode: typeof import('jpeg-js').decode
  export default decode
}
