/**
 * Generates a gentle, real playable 16-bit PCM WAV Buffer (e.g. 52 seconds)
 * so demo Speaking Part 2 recordings can be stored in either local disk
 * or Supabase Storage and seeked to timestamps like 0:42!
 */
export function generateDemoWavBuffer(
  durationSeconds = 52,
  baseFreq = 260
): Buffer {
  const sampleRate = 8000; // compact (~800KB for 52s)
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = sampleRate * durationSeconds;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  // fmt chunk
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  // data chunk
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Soft spoken-cadence chime pulses so waveform & playback are audible and pleasant
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const phrasePos = t % 2.4;
    const env =
      phrasePos < 1.6
        ? Math.sin((Math.PI * phrasePos) / 1.6) * 0.14
        : 0.01;
    const freq = baseFreq + 35 * Math.sin(t * 1.3);
    const sample =
      Math.sin(2 * Math.PI * freq * t) * env +
      Math.sin(2 * Math.PI * (freq * 1.5) * t) * (env * 0.35);
    const int16 = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
    buffer.writeInt16LE(int16, 44 + i * 2);
  }

  return buffer;
}
