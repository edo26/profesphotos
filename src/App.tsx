import React, { useState, useRef } from 'react';
import { Upload, Image as ImageIcon, Camera, RefreshCw, Download, Zap, Check, AlertCircle, Palette } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import './index.css';

const QUALITY_MAP: Record<string, string> = {
  '512': '512',
  '1K': '1K',
  '2K': '2K',
  '4K': '4K',
};

const STYLES = [
  {
    name: 'Executive Corporate',
    clothing: `   - A tailored dark charcoal or navy business blazer.
   - A crisp white dress shirt with a neat collar underneath.
   - The clothing should look naturally worn, not stiff.`,
    background: `   - Clean, smooth, neutral gray gradient backdrop.
   - Slightly lighter on one side to simulate studio key light.
   - No props, no patterns, no distractions.`
  },
  {
    name: 'Tech Startup CEO',
    clothing: `   - A premium minimalist black or dark navy turtleneck sweater.
   - High-quality fine knit texture.
   - Professional but modern and approachable.`,
    background: `   - A subtle, blurred modern office environment with warm ambient lighting.
   - Soft bokeh (out of focus) glass walls or minimalist office elements.
   - Clean and modern tech aesthetic.`
  },
  {
    name: 'Creative Professional',
    clothing: `   - A stylish light grey or textured tweed casual blazer.
   - A neat solid color t-shirt or soft button-down underneath.
   - Artistic, relaxed, yet highly professional and polished.`,
    background: `   - Minimalist warm white background with subtle natural sunlight.
   - Extremely bright, airy, and inviting (high-key lighting).
   - Slight warmth in the overall color grading.`
  },
  {
    name: 'Classic Elegant',
    clothing: `   - A sharp, high-end beige or tan tailored suit jacket.
   - A simple, elegant light blue or white crisp shirt.
   - Extremely elegant and luxurious fabric drape.`,
    background: `   - Classic solid dark, moody backdrop (deep navy or dark charcoal).
   - Very cinematic high-contrast lighting focusing attention entirely on the face.
   - Very subtle vignette.`
  }
];

// Single-model approach using Nano Banana 2 (gemini-3.1-flash-image-preview)

function App() {
  const [apiKey, setApiKey] = useState('');
  const [modelName, setModelName] = useState('gemini-3.1-flash-image-preview');
  
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [quality, setQuality] = useState('2K');
  const [dynamicStyle, setDynamicStyle] = useState(STYLES[0]);
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('');
  const [errorText, setErrorText] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith('image/')) {
        setErrorText('Maaf ya, file yang kamu masukkan sepertinya bukan gambar. Tolong pastikan kamu memilih foto (seperti JPG atau PNG).');
        return;
      }
      setSelectedFile(file);
      setIsUploadingPhoto(true);
      try {
        const base64 = await convertFileToBase64(file);
        setPreviewUrl(base64);
        setGeneratedImageUrl(null);
        setErrorText('');
      } catch (err) {
        setErrorText('Waduh, rupanya ada sedikit masalah saat membaca fotomu. Boleh dicoba upload ulang fotonya ya!');
      } finally {
        setIsUploadingPhoto(false);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.classList.add('dragover');
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        setSelectedFile(file);
        setIsUploadingPhoto(true);
        try {
          const base64 = await convertFileToBase64(file);
          setPreviewUrl(base64);
          setGeneratedImageUrl(null);
          setErrorText('');
        } catch (err) {
          setErrorText('Waduh, rupanya ada sedikit masalah saat membaca fotomu. Boleh dicoba upload ulang fotonya ya!');
        } finally {
          setIsUploadingPhoto(false);
        }
      } else {
        setErrorText('Maaf ya, file yang kamu masukkan sepertinya bukan gambar. Tolong pastikan kamu memilih foto yang valid.');
      }
    }
  };

  const convertFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const generateProfessionalPhoto = async (randomizeStyle = false) => {
    if (!selectedFile) {
      setErrorText('Eits, sepertinya kamu belum memasukkan foto. Yuk upload foto wajahmu dulu!');
      return;
    }
    if (!apiKey) {
      setErrorText('Jangan lupa, kamu perlu memasukkan token Gemini API Key dulu sebelum kita bisa memproses fotomu.');
      return;
    }

    setIsGenerating(true);
    setErrorText('');
    setGeneratedImageUrl(null);

    try {
      const ai = new GoogleGenAI({ apiKey });
      let targetStyle = dynamicStyle;

      // 1. Generate a brand new style via Gemini Text API if requested
      if (randomizeStyle) {
        setStatusText('Memikirkan ide gaya profesional baru (AI Thinking)...');
        try {
          const stylePrompt = `Generate a random, highly creative but strictly PROFESSIONAL headshot style for a corporate/business photo. Be highly descriptive.
Return a valid JSON object EXACTLY like this (no markdown block, just raw JSON):
{
  "name": "Short Catchy Style Name (e.g., Silicon Valley Visionary)",
  "clothing": "Description of the professional clothing to wear (no faces/accessories, only neck-down clothing like shirts, blazers, sweaters, coats)",
  "background": "Description of the background (e.g., modern blurred office, dark cinematic studio, sunny window, minimal loft)"
}`;

          // Using gemini-3-flash-preview
          const styleResponse = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: stylePrompt,
            config: { responseMimeType: 'application/json' }
          });
          
          const styleJsonText = styleResponse.text;
          if (styleJsonText) {
            const generatedStyle = JSON.parse(styleJsonText);
            if (generatedStyle.name && generatedStyle.clothing && generatedStyle.background) {
              targetStyle = {
                 name: generatedStyle.name,
                 clothing: `   - ${generatedStyle.clothing}`,
                 background: `   - ${generatedStyle.background}`
              };
              setDynamicStyle(targetStyle);
            }
          }
        } catch (err) {
          console.warn("Gagal membuat gaya dinamis, kembali ke acak default.", err);
          let nextIndex = Math.floor(Math.random() * STYLES.length);
          targetStyle = STYLES[nextIndex];
          setDynamicStyle(targetStyle); // Fallback to random default
        }
      }

      setStatusText('Sedang memproses foto wajahmu...');
      
      // Read the input image as base64
      const base64Str = await convertFileToBase64(selectedFile);
      const base64Content = base64Str.split(',')[1];
      
      // Build the hyper-realistic professional photo editing prompt
      // KEY INSIGHT: Frame as "photo editing" not "photo generation" to maximize face preservation
      const prompt = `TASK: You are a professional photo editor. EDIT this existing photograph. Do NOT generate a new person. Do NOT create a new face. You are EDITING the existing photo of this real person.

=== PROTECTED ZONE — DO NOT TOUCH ===
The person's face and head are a PROTECTED ZONE. You must NOT regenerate, redraw, or alter them in any way:
- DO NOT CHANGE the face. Keep the EXACT same face from the input photo — same eyes, same nose, same mouth, same jawline, same cheeks, same forehead, same chin, same ears. The face must remain PIXEL-PERFECT identical to the original input.
- DO NOT CHANGE the skin. Keep the exact same skin tone, skin texture, all moles, freckles, scars, wrinkles, blemishes, and skin characteristics. These make the person who they are.
- DO NOT CHANGE the hair. Keep the exact same hairstyle, hair color, hair texture, hair length, and hairline. Not a single strand should change.
- DO NOT CHANGE the eyes. Keep the exact same eye color, eye shape, and eye size.
- DO NOT CHANGE the facial expression. If the person is smiling, keep the smile. If serious, keep serious. Do not modify their expression.
- If the person wears glasses, jewelry, or accessories on their face/head, KEEP them exactly as they are.
- DO NOT apply any beautification, skin smoothing, face slimming, eye enlarging, or any cosmetic modifications to the face.

=== WHAT YOU SHOULD EDIT (ONLY THESE AREAS) ===

1. CLOTHING ONLY: Replace whatever the person is currently wearing (from the neck down only) with a professional outfit:
${targetStyle.clothing}

2. BACKGROUND ONLY: Replace the existing background with a professional studio backdrop:
${targetStyle.background}

3. LIGHTING ADJUSTMENT ONLY: Adjust the lighting on the EXISTING face (do not redraw it) to simulate professional studio lighting:
   - Add soft, flattering studio-style illumination that wraps around the existing face
   - Add subtle catchlight reflections in the existing eyes
   - Add a gentle rim/hair light for depth separation from background
   - The lighting should enhance the existing photo, not replace the face

=== OUTPUT REQUIREMENTS ===
- The result must look like this exact same person walked into a professional photo studio, changed clothes, stood in front of a backdrop, and had their photo taken by a professional photographer with an 85mm portrait lens.
- It must look like a real photograph, NOT like AI art. Maintain all natural skin texture and imperfections.
- The person in the output must be INSTANTLY RECOGNIZABLE as the same person in the input. If someone who knows this person looked at both photos side by side, they should say "that's clearly the same person."
- Output ONLY the edited photograph. No text, no borders, no watermarks.`;

      setStatusText(`AI sedang membuat foto dengan gaya: ${targetStyle.name}...`);

      // Single-call: pass the image + prompt, get new image back
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            text: prompt
          },
          {
            inlineData: {
              mimeType: selectedFile.type,
              data: base64Content,
            }
          }
        ],
        config: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: {
            aspectRatio: aspectRatio,
            imageSize: QUALITY_MAP[quality] || '2K',
          },
        }
      });
      
      // Extract the generated image from response parts
      let foundImage = false;
      if (response.candidates && response.candidates[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData && part.inlineData.data) {
            const mimeType = part.inlineData.mimeType || 'image/png';
            setGeneratedImageUrl(`data:${mimeType};base64,${part.inlineData.data}`);
            foundImage = true;
            break;
          }
        }
      }

      if (!foundImage) {
        throw new Error('Kosong');
      }

      setStatusText('Selesai!');
      
    } catch (error: any) {
      console.error(error);
      const errMsg = error?.message?.toLowerCase() || '';
      let friendlyError = 'Yah, sepertinya ada sedikit kendala dari sisi AI saat memproses fotomu. Coba sekali lagi ya!';
      if (errMsg.includes('api key') || errMsg.includes('key tak valid') || errMsg.includes('unauthorized') || errMsg.includes('api_key_invalid') || error?.status === 401 || error?.status === 403) {
        friendlyError = 'Sepertinya API Key yang kamu masukkan kurang tepat atau belum punya akses nih. Boleh dicek lagi?';
      } else if (errMsg.includes('quota') || errMsg.includes('rate_limit') || errMsg.includes('resource_exhausted') || error?.status === 429) {
        friendlyError = 'Wah, sepertinya kuota API kamu sedang habis atau mencapai batas limit. Istirahat sebentar lalu coba lagi nanti ya.';
      } else if (errMsg.includes('not found') || errMsg.includes('not_found')) {
        friendlyError = 'Model AI yang dipilih tidak ditemukan. Pastikan nama model sudah benar (contoh: gemini-3.1-flash-image-preview).';
      } else if (errMsg.includes('safety') || errMsg.includes('blocked')) {
        friendlyError = 'Foto yang kamu upload terkena filter keamanan AI. Coba gunakan foto selfie wajah yang lebih jelas dan terang ya.';
      }
      
      setErrorText(friendlyError);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (generatedImageUrl) {
      const link = document.createElement('a');
      link.href = generatedImageUrl;
      link.download = `professional_avatar_${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="app-container">
      <header>
        <h1>ProfiGen AI</h1>
        <p>Transform your casual selfies into hyper-realistic, premium LinkedIn & CV professional portraits</p>
      </header>
      
      <div className="main-content">
        {/* Left Column: Settings and Input */}
        <div className="glass-panel">
          
          <div className="section-title">
            <Zap className="text-accent" /> Setting & API Options
          </div>
          
          <div className="form-group mb-2">
            <label>Gemini API Key</label>
            <input 
              type="password" 
              className="form-input" 
              placeholder="AIzaSy..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          <div className="section-title mt-4">
            <Camera className="text-accent" /> Upload Source Photo
          </div>
          
          {isUploadingPhoto ? (
            <div className="file-upload-wrapper" style={{ cursor: 'wait', borderStyle: 'solid', borderColor: 'var(--accent-color)' }}>
              <div className="file-upload-content">
                <div className="loader" style={{ marginBottom: '1rem' }}></div>
                <p>Memuat foto...<br/><span className="text-sm">Harap tunggu sebentar, memproses file ukuran besar</span></p>
              </div>
            </div>
          ) : !previewUrl ? (
            <div 
              className="file-upload-wrapper"
              onClick={(e) => {
                // Prevent double triggering if the user actually clicked the hidden input
                if (e.target !== fileInputRef.current) {
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="file-upload-content">
                <Upload className="upload-icon" />
                <p>Drag & Drop your selfie here<br/><span className="text-sm">or click to browse</span></p>
              </div>
              <input 
                type="file" 
                className="file-upload-input" 
                accept="image/*" 
                ref={fileInputRef}
                onChange={handleFileChange}
              />
            </div>
          ) : (
            <div className="preview-container">
              <img src={previewUrl} alt="Preview" className="preview-image" />
              <button className="remove-btn" onClick={() => {
                setPreviewUrl(null);
                setSelectedFile(null);
                if (fileInputRef.current) {
                  // Reset input value so the same file can be selected again
                  fileInputRef.current.value = '';
                }
              }}>
                x
              </button>
            </div>
          )}

          <div className="section-title mt-4">
            <ImageIcon className="text-accent" /> Aspect Ratio
          </div>
          <div className="options-grid">
            {[
              { id: '1:1', label: 'LinkedIn Profile' },
              { id: '3:4', label: 'CV Portrait' },
              { id: '4:5', label: 'Passport Style' },
              { id: '16:9', label: 'Cover Banner' }
            ].map(ratio => (
              <div 
                key={ratio.id}
                className={`option-card ${aspectRatio === ratio.id ? 'selected' : ''}`}
                onClick={() => setAspectRatio(ratio.id)}
              >
                <div style={{ fontWeight: 600 }}>{ratio.id}</div>
                <div className="text-xs text-muted">{ratio.label}</div>
              </div>
            ))}
          </div>

          <div className="section-title mt-4">
            <Zap className="text-accent" /> Image Quality
          </div>
          <div className="options-grid mb-2">
            {[
              { id: '512', label: '0.5K Quick' },
              { id: '1K', label: '1K Standard' },
              { id: '2K', label: '2K High Def' },
              { id: '4K', label: '4K Ultra HD' }
            ].map(q => (
              <div 
                key={q.id}
                className={`option-card ${quality === q.id ? 'selected' : ''}`}
                onClick={() => setQuality(q.id)}
              >
                <div style={{ fontWeight: 600 }}>{q.id}</div>
                <div className="text-xs text-muted">{q.label}</div>
              </div>
            ))}
          </div>

          {errorText && (
            <div style={{ color: 'var(--error)', display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', padding: '0.8rem', borderRadius: '10px' }}>
              <AlertCircle size={20} />
              <span className="text-sm">{errorText}</span>
            </div>
          )}

          <button 
            className="btn-primary"
            onClick={() => generateProfessionalPhoto(false)}
            disabled={isGenerating || !selectedFile}
          >
            {isGenerating ? (
              <>
                <div className="loader"></div>
                {statusText}
              </>
            ) : (
              <>
                <RefreshCw size={20} />
                Generate Professional Photo
              </>
            )}
          </button>

        </div>

        {/* Right Column: Result */}
        <div className="glass-panel">
          <div className="section-title">
            <Check className="text-accent" /> Professional Result
          </div>
          
          <div className="result-container">
            {isGenerating ? (
              <div className="result-placeholder">
                <div className="loader" style={{ width: '40px', height: '40px', borderWidth: '4px' }}></div>
                <p style={{ color: 'var(--accent-color)', fontWeight: 500 }}>{statusText}</p>
                <p className="text-sm" style={{ textAlign: 'center', maxWidth: '80%' }}>
                  AI sedang memproses foto wajahmu dan mengubahnya menjadi 
                  foto profesional studio dengan pencahayaan sempurna...
                </p>
              </div>
            ) : generatedImageUrl ? (
              <div className="result-image-wrapper">
                <img src={generatedImageUrl} alt="Professional Output" className="result-image" />
              </div>
            ) : (
              <div className="result-placeholder">
                <ImageIcon size={64} style={{ opacity: 0.5 }} />
                <p>Foto profesional hasil AI<br/>akan muncul di sini.</p>
              </div>
            )}

            {generatedImageUrl && (
              <div className="action-buttons" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button className="btn-secondary download-btn" onClick={handleDownload}>
                  <Download size={20} /> Download HD Image
                </button>
                <button 
                  className="btn-primary" 
                  onClick={() => generateProfessionalPhoto(true)}
                  disabled={isGenerating}
                >
                  <Palette size={20} /> Coba Gaya Lain
                </button>
              </div>
            )}
            
            <div style={{ marginTop: 'auto', padding: '1rem', background: 'rgba(0,0,0,0.2)', borderRadius: '10px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              <strong>Gaya Profesional Saat Ini:</strong> <span className="text-accent">{dynamicStyle.name}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
