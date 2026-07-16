import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './dolphin.css';

const defaultPrompts = ['Be serious', 'Be sexy', 'Strike a casual look'];

function App() {
  const videoRef = useRef(null), canvasRef = useRef(null);
  const [stream, setStream] = useState(null), [prompts, setPrompts] = useState(defaultPrompts);
  const [photos, setPhotos] = useState([]), [step, setStep] = useState('ready');
  const [countdown, setCountdown] = useState(null), [results, setResults] = useState([]), [error, setError] = useState('');

  useEffect(() => () => stream?.getTracks().forEach(track => track.stop()), [stream]);
  const startSession = async () => {
    try {
      setError('');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access needs a secure browser page. Open the app at http://localhost:3000.');
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      const video = videoRef.current; video.srcObject = next;
      await new Promise(resolve => { video.onloadedmetadata = resolve; });
      await video.play(); setStream(next); setPhotos([]); setResults([]); setStep('posing');
    } catch (e) { setError(e.name === 'NotAllowedError' ? 'Camera permission is blocked. Click the camera icon in the browser address bar, allow Camera, then reload.' : e.message || 'The camera could not start.'); }
  };
  useEffect(() => {
    if (step !== 'posing' || photos.length >= prompts.length) return;
    let value = 5; setCountdown(value);
    const timer = setInterval(() => { value -= 1; if (value === 0) { clearInterval(timer); takePhoto(); } else setCountdown(value); }, 1000);
    return () => clearInterval(timer);
  }, [step, photos.length]);
  const takePhoto = () => {
    const video = videoRef.current, canvas = canvasRef.current; canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0); const image = canvas.toDataURL('image/jpeg', .82); setPhotos(old => [...old, image]);
  };
  useEffect(() => { if (photos.length === prompts.length && step === 'posing') { setStep('review'); analyze(photos); } }, [photos]);
  const analyze = async images => { setStep('analyzing'); try { const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ photos: images.map((image, i) => ({ image, instruction: prompts[i] })) }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setResults(data.results); setStep('done'); } catch (e) { setError(e.message); setStep('done'); } };
  const changePrompt = (i, value) => setPrompts(old => old.map((prompt, index) => index === i ? value : prompt));
  const active = Math.min(photos.length, prompts.length - 1);
  return <div className="page"><div className="waves"/><header><div className="sun">☼</div><p className="kicker">POSE · PLAY · DISCOVER</p><h1>Blue<span>bird</span> Studio</h1><p className="intro">Your sunny little AI portrait coach. Three moods, three moments, one playful session.</p></header>
    <main><section className="studio-card"><div className="progress">{prompts.map((_, i) => <span className={i < photos.length ? 'done' : i === active && step === 'posing' ? 'current' : ''} key={i}>{i < photos.length ? '✓' : i + 1}</span>)}</div><div className={`view ${step === 'posing' ? 'live' : ''}`}><video ref={videoRef} autoPlay playsInline muted/><canvas ref={canvasRef}/>{step === 'ready' && <div className="placeholder"><div>📷</div><b>Ready for your close-up?</b><small>Start the camera and follow your prompts</small></div>}{step === 'posing' && <div className="prompt-overlay"><p>Pose {photos.length + 1} of 3</p><h2>{prompts[active]}</h2><strong>{countdown}</strong></div>}{step === 'analyzing' && <div className="placeholder"><div>🤖</div><b>Reading your poses...</b><small>Your AI coach is writing kind, useful notes</small></div>}</div><div className="prompt-editor">{prompts.map((prompt, i) => <label key={i}>Pose {i + 1}<input value={prompt} onChange={e => changePrompt(i, e.target.value)}/></label>)}</div><button className="primary" onClick={startSession} disabled={step === 'posing' || step === 'analyzing'}>{step === 'ready' ? '📹 Start pose session' : '↻ New pose session'}</button>{error && <p className="error">{error}</p>}<p className="hint">A 5-second countdown starts automatically for each pose.</p></section>
      {step === 'done' && <section className="results"><div className="results-heading"><div>🤖</div><span><p className="kicker">YOUR AI COACH SAYS</p><h2>Look at you, star!</h2></span></div>{photos.map((photo, i) => <article className="result" key={photo}><img src={photo}/><div><p className="tag">POSE {i + 1} · {prompts[i]}</p><p>{results[i] || 'Your coach could not evaluate this pose.'}</p></div></article>)}</section>}
    </main><footer>Made for sunny days <span>✦</span> and brave poses</footer></div>;
}
createRoot(document.getElementById('root')).render(<StrictMode><App/></StrictMode>);
