export async function createAudioMeter(sensitivity = 1) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const dataArray = new Uint8Array(analyser.fftSize);
  const baseGain = 2.5;

  // Сырое значение: без чувствительности и без обрезки на 100.
  // Используется при калибровке, чтобы подобрать sensitivity.
  function getRawValue() {
    analyser.getByteTimeDomainData(dataArray);

    let sumSquares = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const v = (dataArray[i] - 128) / 128;
      sumSquares += v * v;
    }

    const rms = Math.sqrt(sumSquares / dataArray.length);
    return rms * 100 * baseGain;
  }

  return {
    getRawValue,
    getLevel() {
      const value = getRawValue() * sensitivity;
      return Math.max(0, Math.min(100, Math.round(value)));
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop());
      audioContext.close();
    },
  };
}
