import { useEffect, useState, type ChangeEvent } from 'react';
import { Download, Film, Image as ImageIcon, Music2, Upload } from 'lucide-react';
import {
  collection,
  db,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type User,
} from '../lib/firebase';

interface LookbookStudioProps {
  user: User | null;
}

type StudioTab = 'image' | 'video' | 'music';

interface CreationRecord {
  id: string;
  kind: 'image' | 'video' | 'music' | 'note';
  prompt: string;
  model: string;
  resultText: string;
}

export function LookbookStudio({ user }: LookbookStudioProps) {
  const [tab, setTab] = useState<StudioTab>('image');
  const [history, setHistory] = useState<CreationRecord[]>([]);

  // Image generator state (gemini-nano-banana-3, 1K / 2K / 4K)
  const [imgPrompt, setImgPrompt] = useState(
    'Editorial studio portrait of a blush feather jacket paired with ivory wide-leg satin trousers against a pale cool limestone cyclorama, soft diffused lighting.'
  );
  const [imgSize, setImgSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [imgAspect, setImgAspect] = useState<'3:4' | '1:1' | '4:3' | '16:9' | '9:16'>('3:4');
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState('');
  const [imgResult, setImgResult] = useState<string | null>(null);

  // Photo-to-video state (gemini-omni-1.2-flash, 16:9 or 9:16)
  const [videoFile, setVideoFile] = useState<{ name: string; mimeType: string; base64: string; preview: string } | null>(null);
  const [videoPrompt, setVideoPrompt] = useState(
    'Gentle slow-motion runway walk toward camera as soft breeze lifts the satin pleats under clean daylight.'
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState('');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  // Music state (lyria-4)
  const [musicPrompt, setMusicPrompt] = useState(
    'Minimalist luxury fashion runway score with brushed piano chords, warm strings, and a subtle pulsing bassline, 112 BPM.'
  );
  const [musicFormat, setMusicFormat] = useState<'audio/mpeg' | 'audio/wav'>('audio/mpeg');
  const [musicEditMode, setMusicEditMode] = useState(false);
  const [lastMusicInteractionId, setLastMusicInteractionId] = useState('');
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicLyrics, setMusicLyrics] = useState('');

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setHistory([]);
      return;
    }
    const path = `users/${uid}/creations`;
    getDocs(query(collection(db, 'users', uid, 'creations'), orderBy('createdAt', 'desc'), limit(20)))
      .then((snap) => {
        const rows: CreationRecord[] = [];
        snap.forEach((d) => {
          const data = d.data();
          rows.push({
            id: d.id,
            kind: data.kind,
            prompt: data.prompt,
            model: data.model,
            resultText: data.resultText,
          });
        });
        setHistory(rows);
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      });
  }, [user?.uid]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (musicUrl) URL.revokeObjectURL(musicUrl);
    };
  }, [musicUrl]);

  async function saveCreation(kind: 'image' | 'video' | 'music', prompt: string, model: string, resultText: string) {
    const record: CreationRecord = {
      id: `cr-${Date.now()}`,
      kind,
      prompt: prompt.slice(0, 1000),
      model: model.slice(0, 80),
      resultText: resultText.slice(0, 4000),
    };
    setHistory((prev) => [record, ...prev].slice(0, 20));
    if (user?.uid && user.emailVerified) {
      const path = `users/${user.uid}/creations/${record.id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'creations', record.id), {
          ownerId: user.uid,
          kind: record.kind,
          prompt: record.prompt,
          model: record.model,
          resultText: record.resultText,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }
  }

  async function handleGenerateImage() {
    if (!imgPrompt.trim()) {
      setImgError('Please enter a prompt for the image.');
      return;
    }
    setImgLoading(true);
    setImgError('');
    try {
      const res = await fetch('/api/studio/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imgPrompt, size: imgSize, aspectRatio: imgAspect }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImgError(data.error || 'Image generation failed.');
        return;
      }
      setImgResult(data.imageUrl);
      await saveCreation('image', imgPrompt, data.model, `Generated ${imgSize} editorial image (${imgAspect}).`);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setImgLoading(false);
    }
  }

  function handleVideoFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setVideoError('Please upload a PNG, JPEG, or WebP photo.');
      return;
    }
    setVideoError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setVideoFile({ name: file.name, mimeType: file.type, base64, preview: result });
    };
    reader.readAsDataURL(file);
  }

  async function handleAnimateVideo() {
    if (!videoFile) {
      setVideoError('Please upload a photo first.');
      return;
    }
    setVideoLoading(true);
    setVideoError('');
    try {
      const res = await fetch('/api/studio/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt,
          imageBase64: videoFile.base64,
          mimeType: videoFile.mimeType,
          aspectRatio: videoAspect,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Video generation failed.' }));
        setVideoError(data.error || 'Video generation failed.');
        return;
      }
      const blob = await res.blob();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      await saveCreation('video', videoPrompt, 'gemini-omni-1.2-flash', `Animated photo (${videoAspect}).`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setVideoLoading(false);
    }
  }

  async function handleGenerateMusic() {
    if (!musicPrompt.trim()) {
      setMusicError('Please enter a prompt for the runway soundtrack.');
      return;
    }
    setMusicLoading(true);
    setMusicError('');
    try {
      const res = await fetch('/api/studio/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt,
          format: musicFormat,
          previousInteractionId: musicEditMode && lastMusicInteractionId ? lastMusicInteractionId : undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Music generation failed.' }));
        setMusicError(data.error || 'Music generation failed.');
        return;
      }
      const id = res.headers.get('X-Interaction-Id') || '';
      const rawLyrics = res.headers.get('X-Lyrics') || '';
      const decodedLyrics = rawLyrics ? decodeURIComponent(rawLyrics) : '';
      const blob = await res.blob();
      if (musicUrl) URL.revokeObjectURL(musicUrl);
      setMusicUrl(URL.createObjectURL(blob));
      setLastMusicInteractionId(id);
      setMusicLyrics(decodedLyrics);
      await saveCreation('music', musicPrompt, 'lyria-4', decodedLyrics || `Composed ${musicFormat} runway track.`);
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setMusicLoading(false);
    }
  }

  return (
    <main className="h-full overflow-y-auto bg-[#f6f9fc]">
      <div className="mx-auto max-w-6xl px-6 py-10 md:px-12">
        <div className="flex flex-col gap-6 border-b border-[#e6ebf0] pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="wide text-[10px] tracking-[0.16em] text-[#737b86]">
              Spring Summer 2027 · Creative Studio
            </p>
            <h2 className="wide mt-2 text-2xl tracking-[0.16em] text-[#16191f]">
              Lookbook Studio
            </h2>
          </div>

          <div className="flex items-center gap-6" role="tablist" aria-label="Studio tools">
            {(
              [
                { id: 'image', label: 'Editorial Image', Icon: ImageIcon },
                { id: 'video', label: 'Animate Photo', Icon: Film },
                { id: 'music', label: 'Runway Score', Icon: Music2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`wide flex items-center gap-2 border-b-2 pb-2 text-[10.5px] tracking-[0.14em] transition-colors ${
                  tab === id
                    ? 'border-[#16191f] text-[#16191f]'
                    : 'border-transparent text-[#a4adb8] hover:text-[#16191f]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* IMAGE STUDIO */}
        {tab === 'image' && (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5 bg-white border border-[#e6ebf0] p-6">
              <div>
                <label htmlFor="img-prompt" className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">
                  Creative Direction
                </label>
                <textarea
                  id="img-prompt"
                  rows={5}
                  value={imgPrompt}
                  onChange={(e) => setImgPrompt(e.target.value)}
                  className="mt-2 w-full border border-[#e6ebf0] bg-[#f6f9fc] p-3 text-sm text-[#16191f] leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">Resolution</span>
                  <div className="mt-2 flex border border-[#e6ebf0]">
                    {(['1K', '2K', '4K'] as const).map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setImgSize(size)}
                        className={`wide flex-1 py-2 text-[10px] tracking-[0.12em] transition-colors ${
                          imgSize === size ? 'bg-[#16191f] text-white' : 'bg-white text-[#737b86] hover:bg-[#f1f5fa]'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="img-aspect" className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">
                    Aspect Ratio
                  </label>
                  <select
                    id="img-aspect"
                    value={imgAspect}
                    onChange={(e) => setImgAspect(e.target.value as typeof imgAspect)}
                    className="mt-2 w-full border border-[#e6ebf0] bg-white px-3 py-2 text-xs text-[#16191f]"
                  >
                    <option value="3:4">3:4 Portrait</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="4:3">4:3 Editorial</option>
                    <option value="16:9">16:9 Widescreen</option>
                    <option value="9:16">9:16 Vertical</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={imgLoading}
                onClick={handleGenerateImage}
                className="wide w-full bg-[#16191f] py-3 text-[10.5px] tracking-[0.16em] text-white transition-opacity disabled:opacity-50"
              >
                {imgLoading ? 'Generating Frame…' : `Generate ${imgSize} Image`}
              </button>

              {imgError && (
                <div role="alert" className="border border-[#d8a7a0] bg-[#fdf6f5] p-3.5 text-xs leading-relaxed text-[#7c3d34]">
                  {imgError}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex min-h-[420px] items-center justify-center border border-[#e6ebf0] bg-white p-6">
              {imgResult ? (
                <div className="w-full space-y-4">
                  <img
                    src={imgResult}
                    alt="Generated RAI&CO. editorial look"
                    className="mx-auto max-h-[520px] w-auto object-contain"
                  />
                  <div className="flex justify-end">
                    <a
                      href={imgResult}
                      download={`rai-co-${imgSize.toLowerCase()}.png`}
                      className="wide inline-flex items-center gap-2 border border-[#16191f] px-4 py-2 text-[10px] tracking-[0.14em]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  </div>
                </div>
              ) : (
                <div className="max-w-sm text-center space-y-2">
                  <p className="wide text-[11px] tracking-[0.16em] text-[#16191f]">Canvas Ready</p>
                  <p className="text-xs leading-relaxed text-[#737b86]">
                    Select a resolution (1K, 2K, or 4K) and aspect ratio to render a new RAI&amp;CO.
                    campaign still.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIDEO STUDIO */}
        {tab === 'video' && (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5 bg-white border border-[#e6ebf0] p-6">
              <div>
                <span className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">Source Photograph</span>
                <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-[#a4adb8] bg-[#f6f9fc] p-6 text-center transition-colors hover:bg-[#eef4f9]">
                  <Upload className="h-5 w-5 text-[#737b86]" />
                  <span className="text-xs text-[#16191f]">
                    {videoFile ? videoFile.name : 'Upload PNG, JPEG, or WebP photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleVideoFileChange}
                  />
                </label>
              </div>

              <div>
                <label htmlFor="video-prompt" className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">
                  Motion Direction
                </label>
                <textarea
                  id="video-prompt"
                  rows={4}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  className="mt-2 w-full border border-[#e6ebf0] bg-[#f6f9fc] p-3 text-sm text-[#16191f] leading-relaxed"
                />
              </div>

              <div>
                <span className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">Video Aspect Ratio</span>
                <div className="mt-2 flex border border-[#e6ebf0]">
                  {(['16:9', '9:16'] as const).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setVideoAspect(ar)}
                      className={`wide flex-1 py-2 text-[10px] tracking-[0.12em] transition-colors ${
                        videoAspect === ar ? 'bg-[#16191f] text-white' : 'bg-white text-[#737b86] hover:bg-[#f1f5fa]'
                      }`}
                    >
                      {ar === '16:9' ? '16:9 Landscape' : '9:16 Portrait'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={videoLoading}
                onClick={handleAnimateVideo}
                className="wide w-full bg-[#16191f] py-3 text-[10.5px] tracking-[0.16em] text-white transition-opacity disabled:opacity-50"
              >
                {videoLoading ? 'Animating Photo…' : `Animate (${videoAspect})`}
              </button>

              {videoError && (
                <div role="alert" className="border border-[#d8a7a0] bg-[#fdf6f5] p-3.5 text-xs leading-relaxed text-[#7c3d34]">
                  {videoError}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex min-h-[420px] items-center justify-center border border-[#e6ebf0] bg-white p-6">
              {videoUrl ? (
                <video
                  src={videoUrl}
                  controls
                  autoPlay
                  loop
                  className="max-h-[500px] w-full object-contain bg-[#f1f5fa]"
                />
              ) : videoFile ? (
                <img
                  src={videoFile.preview}
                  alt="Uploaded source frame"
                  className="max-h-[460px] w-auto object-contain"
                />
              ) : (
                <div className="max-w-sm text-center space-y-2">
                  <p className="wide text-[11px] tracking-[0.16em] text-[#16191f]">Motion Preview</p>
                  <p className="text-xs leading-relaxed text-[#737b86]">
                    Upload a photograph and choose 16:9 landscape or 9:16 portrait to animate a
                    6-second runway clip.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MUSIC STUDIO */}
        {tab === 'music' && (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5 bg-white border border-[#e6ebf0] p-6">
              <div>
                <label htmlFor="music-prompt" className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">
                  Soundtrack Brief
                </label>
                <textarea
                  id="music-prompt"
                  rows={5}
                  value={musicPrompt}
                  onChange={(e) => setMusicPrompt(e.target.value)}
                  className="mt-2 w-full border border-[#e6ebf0] bg-[#f6f9fc] p-3 text-sm text-[#16191f] leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="wide block text-[10px] tracking-[0.14em] text-[#737b86]">Format</span>
                  <div className="mt-2 flex border border-[#e6ebf0]">
                    {(
                      [
                        { v: 'audio/mpeg', l: 'MP3' },
                        { v: 'audio/wav', l: 'WAV' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => setMusicFormat(opt.v)}
                        className={`wide flex-1 py-2 text-[10px] tracking-[0.12em] transition-colors ${
                          musicFormat === opt.v
                            ? 'bg-[#16191f] text-white'
                            : 'bg-white text-[#737b86] hover:bg-[#f1f5fa]'
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-[#737b86] pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={musicEditMode}
                      disabled={!lastMusicInteractionId}
                      onChange={(e) => setMusicEditMode(e.target.checked)}
                    />
                    Edit previous track
                  </label>
                </div>
              </div>

              <button
                type="button"
                disabled={musicLoading}
                onClick={handleGenerateMusic}
                className="wide w-full bg-[#16191f] py-3 text-[10.5px] tracking-[0.16em] text-white transition-opacity disabled:opacity-50"
              >
                {musicLoading ? 'Composing Score…' : musicEditMode ? 'Refine Soundtrack' : 'Compose Soundtrack'}
              </button>

              {musicError && (
                <div role="alert" className="border border-[#d8a7a0] bg-[#fdf6f5] p-3.5 text-xs leading-relaxed text-[#7c3d34]">
                  {musicError}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center gap-5 border border-[#e6ebf0] bg-white p-8 min-h-[340px]">
              {musicUrl ? (
                <>
                  <p className="wide text-[10.5px] tracking-[0.14em] text-[#16191f]">
                    Runway Composition Ready
                  </p>
                  <audio controls src={musicUrl} className="w-full" />
                  <div className="flex justify-end">
                    <a
                      href={musicUrl}
                      download={musicFormat === 'audio/wav' ? 'rai-co-score.wav' : 'rai-co-score.mp3'}
                      className="wide inline-flex items-center gap-2 border border-[#16191f] px-4 py-2 text-[10px] tracking-[0.14em]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  </div>
                  {musicLyrics && (
                    <pre className="whitespace-pre-wrap border-t border-[#e6ebf0] pt-4 text-xs leading-relaxed text-[#737b86]">
                      {musicLyrics}
                    </pre>
                  )}
                </>
              ) : (
                <div className="mx-auto max-w-sm text-center space-y-2">
                  <p className="wide text-[11px] tracking-[0.16em] text-[#16191f]">Audio Stage</p>
                  <p className="text-xs leading-relaxed text-[#737b86]">
                    Compose a full-length runway score in MP3 or lossless WAV and refine sections or
                    stems across turns.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Saved studio log */}
        {history.length > 0 && (
          <section className="mt-10 border-t border-[#e6ebf0] pt-8">
            <h3 className="wide text-[11px] tracking-[0.16em] text-[#16191f]">Session Log</h3>
            <div className="mt-4 divide-y divide-[#e6ebf0] border border-[#e6ebf0] bg-white">
              {history.map((item) => (
                <div key={item.id} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs text-[#16191f]">{item.prompt}</p>
                    <p className="mt-0.5 text-[11px] text-[#737b86]">
                      {item.kind} · {item.model}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#737b86] shrink-0">{item.resultText}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
