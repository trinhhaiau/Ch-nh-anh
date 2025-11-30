
import React, { useState, useCallback, useRef, ChangeEvent, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { UploadIcon, DownloadIcon, LinkIcon, UnlinkIcon, SparklesIcon, XMarkIcon, PhotoIcon } from './components/Icons';

type ImageState = {
  file: File | null;
  src: string | null;
  width: number;
  height: number;
};

// Helper function to convert a File to a GoogleGenerativeAI.Part
const fileToGenerativePart = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(file);
  });
  return {
    inlineData: {
      data: await base64EncodedDataPromise,
      mimeType: file.type,
    },
  };
};

// Helper function to create URL-friendly slugs
const slugify = (str: string) => {
  str = str.toLowerCase().trim();
  str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // Remove accents
  str = str.replace(/[đĐ]/g, 'd'); // Handle the 'đ' character
  str = str.replace(/[^a-z0-9\s-]/g, '') // Remove invalid chars
           .replace(/\s+/g, '-'); // Replace spaces with hyphens
  return str;
}


const App: React.FC = () => {
  const [originalImage, setOriginalImage] = useState<ImageState>({ file: null, src: null, width: 0, height: 0 });
  const [resizedImage, setResizedImage] = useState<{ src: string | null; width: number; height: number }>({ src: null, width: 0, height: 0 });
  const [targetWidth, setTargetWidth] = useState<number | string>('');
  const [targetHeight, setTargetHeight] = useState<number | string>('');
  const [keepAspectRatio, setKeepAspectRatio] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Naming states
  const [themeInput, setThemeInput] = useState<string>('');
  const [generatedFilename, setGeneratedFilename] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [namingError, setNamingError] = useState<string | null>(null);

  // Sequential naming states
  const [sequenceBaseName, setSequenceBaseName] = useState<string | null>(null);
  const [sequenceCounter, setSequenceCounter] = useState<number>(1);
  const [sequenceStartNumber, setSequenceStartNumber] = useState<string>('1');


  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Resets only the image selection, keeping user's settings.
  const handleLoadAnotherImage = () => {
    setOriginalImage({ file: null, src: null, width: 0, height: 0 });
    setResizedImage({ src: null, width: 0, height: 0 });
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = useCallback((file: File) => {
    if (!file || !file.type.startsWith('image/')) {
      setError('Vui lòng chọn một tệp hình ảnh hợp lệ (PNG, JPG, WEBP, etc.).');
      return;
    }

    setResizedImage({ src: null, width: 0, height: 0 });
    setError(null);
    setNamingError(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const newWidth = img.naturalWidth;
        const newHeight = img.naturalHeight;
        
        setOriginalImage({ file, src, width: newWidth, height: newHeight });

        // Auto-increment logic for sequential naming
        if (sequenceBaseName) {
            setSequenceCounter(prevCounter => {
                const newCounter = prevCounter + 1;
                setGeneratedFilename(`${sequenceBaseName}-${newCounter}`);
                return newCounter;
            });
        } else {
             // Clear filename from previous image if not in sequence mode
            setGeneratedFilename(null);
        }

        if (targetWidth === '' && targetHeight === '') {
            const defaultWidth = Math.round(newWidth / 2);
            setTargetWidth(defaultWidth);
            setTargetHeight(Math.round(defaultWidth * (newHeight / newWidth)));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }, [sequenceBaseName, targetWidth, targetHeight]);


  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      // Don't paste if an input field is focused, to allow pasting text.
      const activeElement = document.activeElement;
      if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
          return;
      }

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            // We have an image file, let's use it
            event.preventDefault();
            handleFileChange(file);
            break; // We only handle the first image found
          }
        }
      }
    };

    document.addEventListener('paste', handlePaste);

    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [handleFileChange]);


  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileChange(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('border-sky-400', 'bg-slate-700/50');
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileChange(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.add('border-sky-400', 'bg-slate-700/50');
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('border-sky-400', 'bg-slate-700/50');
  };


  const handleDimensionChange = (dimension: 'width' | 'height', value: string) => {
    const numValue = parseInt(value, 10);
    if (isNaN(numValue) || numValue < 0) {
      if (dimension === 'width') setTargetWidth('');
      else setTargetHeight('');
      return;
    };

    if (dimension === 'width') {
      setTargetWidth(numValue);
      if (keepAspectRatio && originalImage.width > 0) {
        const aspectRatio = originalImage.height / originalImage.width;
        setTargetHeight(Math.round(numValue * aspectRatio));
      }
    } else {
      setTargetHeight(numValue);
      if (keepAspectRatio && originalImage.height > 0) {
        const aspectRatio = originalImage.width / originalImage.height;
        setTargetWidth(Math.round(numValue * aspectRatio));
      }
    }
  };
  
  const handleGenerateAiName = async () => {
    if (!originalImage.file || !themeInput.trim()) {
        setNamingError('Vui lòng nhập chủ đề để AI tạo tên.');
        return;
    }
    if (!process.env.API_KEY) {
        setNamingError('API key cho Gemini chưa được cấu hình.');
        return;
    }
    
    setIsAiLoading(true);
    setNamingError(null);
    setGeneratedFilename(null);
    setSequenceBaseName(null); // Exit sequential mode

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const imagePart = await fileToGenerativePart(originalImage.file);

        const prompt = `Dựa vào hình ảnh này và chủ đề "${themeInput}", hãy tạo một tên tệp ngắn gọn, mô tả, không chứa dấu, viết bằng chữ thường và các từ được nối với nhau bằng dấu gạch ngang (ví dụ: chu-cho-golden-dang-choi-tren-bai-bien). Chỉ trả về tên tệp, không có giải thích hay tiền tố nào khác.`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-preview-04-17',
            contents: { parts: [imagePart, { text: prompt }] },
        });
        
        const generatedName = slugify(response.text);
        
        if (generatedName) {
            setGeneratedFilename(generatedName);
        } else {
            setNamingError('AI không thể tạo tên. Vui lòng thử lại với chủ đề khác.');
        }

    } catch (err) {
        console.error("AI name generation failed:", err);
        setNamingError('Đã xảy ra lỗi khi tạo tên bằng AI. Vui lòng xem console.');
    } finally {
        setIsAiLoading(false);
    }
  };

  const handleGenerateSequenceName = () => {
    if (!themeInput.trim()) {
        setNamingError('Vui lòng nhập chủ đề để làm tên cơ sở.');
        return;
    }
    setNamingError(null);
    const baseName = slugify(themeInput);
    setSequenceBaseName(baseName);

    const startNum = parseInt(sequenceStartNumber, 10);
    // Use parsed number, default to 1 if invalid or less than 1
    const initialCounter = !isNaN(startNum) && startNum > 0 ? startNum : 1;

    setSequenceCounter(initialCounter);
    setGeneratedFilename(`${baseName}-${initialCounter}`);
  };


  const handleResize = useCallback(() => {
    if (!originalImage.src || !targetWidth || !targetHeight) {
      setError('Kích thước không hợp lệ hoặc không có ảnh gốc.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setResizedImage({ src: null, width: 0, height: 0 });

    const img = new Image();
    img.src = originalImage.src;
    img.onload = () => {
      const finalWidth = Number(targetWidth);
      const finalHeight = Number(targetHeight);
      const canvas = document.createElement('canvas');
      canvas.width = finalWidth;
      canvas.height = finalHeight;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.imageSmoothingQuality = 'high';

        const sRatio = img.width / img.height;
        const dRatio = finalWidth / finalHeight;
        let drawWidth, drawHeight, dx, dy;

        // Logic to "cover" the frame, preserving aspect ratio and cropping.
        if (sRatio > dRatio) {
            // Original image is wider than the target frame.
            // Match height and crop width.
            drawHeight = finalHeight;
            drawWidth = drawHeight * sRatio;
            dx = (finalWidth - drawWidth) / 2;
            dy = 0;
        } else {
            // Original image is taller than or has the same aspect ratio as the target frame.
            // Match width and crop height.
            drawWidth = finalWidth;
            drawHeight = drawWidth / sRatio;
            dx = 0;
            dy = (finalHeight - drawHeight) / 2;
        }
        
        ctx.drawImage(img, dx, dy, drawWidth, drawHeight);

        const resizedSrc = canvas.toDataURL(originalImage.file?.type || 'image/png', 1.0);
        setResizedImage({ src: resizedSrc, width: finalWidth, height: finalHeight });
      } else {
         setError('Không thể tạo context canvas để thay đổi kích thước ảnh.');
      }
      setIsLoading(false);
    };
    img.onerror = () => {
        setError('Không thể tải ảnh gốc để xử lý.');
        setIsLoading(false);
    }
  }, [originalImage.src, originalImage.file?.type, targetWidth, targetHeight]);

  const handleDownload = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!resizedImage.src) return;
    const link = document.createElement('a');
    link.href = resizedImage.src;
    
    const extension = originalImage.file?.name.split('.').pop() || 'png';
    
    if (generatedFilename) {
        link.download = `${generatedFilename}.${extension}`;
    } else {
        const originalName = originalImage.file?.name.split('.').slice(0, -1).join('.') || 'resized-image';
        link.download = `${originalName}-${resizedImage.width}x${resizedImage.height}.${extension}`;
    }

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [resizedImage.src, resizedImage.width, resizedImage.height, originalImage.file, generatedFilename]);
  
  const Dropzone = () => (
     <div
      onClick={() => fileInputRef.current?.click()}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className="w-full h-80 border-2 border-dashed border-slate-600 rounded-2xl flex flex-col justify-center items-center cursor-pointer hover:border-sky-500 transition-all duration-300 bg-slate-800/50 p-6 text-center"
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        className="hidden"
        accept="image/*"
      />
      <div className="p-4 bg-slate-700/50 rounded-full mb-4">
        <UploadIcon className="w-10 h-10 text-sky-400" />
      </div>
      <p className="text-xl font-semibold text-slate-200">Kéo và thả ảnh vào đây</p>
      <p className="text-slate-400 mt-1">hoặc</p>
      <button
        type="button"
        className="mt-4 px-6 py-2 bg-sky-600 text-white font-semibold rounded-lg shadow-md hover:bg-sky-700 transition-colors"
      >
        Chọn từ máy tính
      </button>
      <p className="text-slate-500 mt-4 text-sm">Mẹo: Bạn cũng có thể dán ảnh từ clipboard (Ctrl+V)</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-900 font-sans p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="text-center mb-10">
          <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-cyan-300">
            Trình Chỉnh Sửa Kích Thước Ảnh
          </h1>
          <p className="mt-3 text-lg text-slate-400 max-w-2xl mx-auto">
            Thay đổi kích thước và đặt tên hình ảnh một cách thông minh và nhanh chóng.
          </p>
        </header>

        {error && (
            <div className="mb-6 bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg relative flex items-center" role="alert">
                <span className="block sm:inline">{error}</span>
                <button type="button" onClick={() => setError(null)} className="absolute top-0 bottom-0 right-0 px-4 py-3">
                    <XMarkIcon className="h-6 w-6 text-red-400"/>
                </button>
            </div>
        )}

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Controls Column */}
          <div className="bg-slate-800/50 p-6 rounded-2xl shadow-2xl shadow-black/20 border border-slate-700/50">
            {!originalImage.src ? (
                <Dropzone />
            ) : (
                <>
                <h2 className="text-2xl font-bold text-slate-100 mb-6">Cài đặt</h2>
                
                <div className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-slate-400 mb-2">Kích thước mới</label>
                        <div className="flex items-center space-x-2">
                            <input
                                type="number"
                                placeholder="Rộng"
                                value={targetWidth}
                                onChange={(e) => handleDimensionChange('width', e.target.value)}
                                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition"
                            />
                            <button type="button" onClick={() => setKeepAspectRatio(!keepAspectRatio)} className="p-2 rounded-md hover:bg-slate-600 transition-colors">
                                {keepAspectRatio ? <LinkIcon className="w-6 h-6 text-sky-400"/> : <UnlinkIcon className="w-6 h-6 text-slate-400" />}
                            </button>
                            <input
                                type="number"
                                placeholder="Cao"
                                value={targetHeight}
                                onChange={(e) => handleDimensionChange('height', e.target.value)}
                                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition"
                            />
                        </div>
                    </div>

                    {/* Naming Section */}
                    <div className="border-t border-slate-700 pt-6">
                      <label className="text-lg font-semibold text-slate-300">Tạo tên tệp tùy chỉnh</label>
                      <p className="text-sm text-slate-400 mb-3">Nhập chủ đề để tạo tên tệp bằng AI hoặc theo số thứ tự.</p>
                      <div className="flex flex-col space-y-3">
                          <input
                              type="text"
                              placeholder="Ví dụ: 'hoàng hôn trên biển', 'mèo con dễ thương'"
                              value={themeInput}
                              onChange={(e) => {
                                  setThemeInput(e.target.value);
                                  if (namingError) setNamingError(null);
                              }}
                              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
                              disabled={isAiLoading}
                          />
                          <div className="grid grid-cols-1 gap-3">
                            <button
                                type="button"
                                onClick={handleGenerateAiName}
                                disabled={isAiLoading || !themeInput.trim()}
                                className="w-full flex items-center justify-center py-2.5 px-4 bg-gradient-to-r from-purple-600 to-indigo-500 text-white font-semibold rounded-lg shadow-lg hover:from-purple-700 hover:to-indigo-600 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isAiLoading ? (
                                    <>
                                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                        Đang nghĩ...
                                    </>
                                ) : (
                                    <>
                                        <SparklesIcon className="w-5 h-5 mr-2" />
                                        Gợi ý tên (AI)
                                    </>
                                )}
                            </button>
                            <div className="flex gap-2">
                                <input
                                    type="number"
                                    value={sequenceStartNumber}
                                    onChange={(e) => setSequenceStartNumber(e.target.value)}
                                    min="1"
                                    className="w-24 px-3 py-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition"
                                    aria-label="Số bắt đầu cho chuỗi"
                                    disabled={isAiLoading}
                                />
                                <button
                                    type="button"
                                    onClick={handleGenerateSequenceName}
                                    disabled={isAiLoading || !themeInput.trim()}
                                    className="flex-grow flex items-center justify-center py-2.5 px-4 bg-slate-600 text-white font-semibold rounded-lg shadow-lg hover:bg-slate-700 transition-colors duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Tạo tên & Đếm số
                                </button>
                            </div>
                          </div>
                      </div>
                      {namingError && (
                          <p className="mt-2 text-sm text-red-400">{namingError}</p>
                      )}
                      {generatedFilename && (
                          <div className="mt-3 p-3 bg-slate-900/50 rounded-lg border border-slate-700">
                              <p className="text-sm text-slate-400">Tên tệp sẽ được dùng để tải về:</p>
                              <p className="font-mono text-cyan-300 break-all mt-1">{generatedFilename}.{originalImage.file?.name.split('.').pop() || 'png'}</p>
                          </div>
                      )}
                    </div>


                    <button
                        type="button"
                        onClick={handleResize}
                        disabled={isLoading || !targetWidth || !targetHeight}
                        className="w-full flex items-center justify-center py-3 px-4 bg-gradient-to-r from-sky-600 to-cyan-500 text-white font-bold rounded-lg shadow-lg hover:from-sky-700 hover:to-cyan-600 transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                    >
                        {isLoading ? (
                            <>
                                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Đang xử lý...
                            </>
                        ) : (
                            <>
                                <SparklesIcon className="w-5 h-5 mr-2" />
                                Thay đổi kích thước
                            </>
                        )}
                    </button>

                    {resizedImage.src && (
                        <button
                            type="button"
                            onClick={handleDownload}
                            className="w-full flex items-center justify-center py-3 px-4 bg-emerald-600 text-white font-bold rounded-lg shadow-lg hover:bg-emerald-700 transition-colors duration-300"
                        >
                            <DownloadIcon className="w-5 h-5 mr-2" />
                            Tải ảnh xuống
                        </button>
                    )}
                    
                    <button
                        type="button"
                        onClick={handleLoadAnotherImage}
                        className="w-full text-slate-400 hover:text-white hover:bg-slate-700 py-2 rounded-lg transition-colors"
                    >
                        Tải ảnh khác
                    </button>
                </div>
                </>
            )}
            </div>

            {/* Image Preview Column */}
            <div className="space-y-8">
              <ImageDisplay title="Ảnh Gốc" imageState={originalImage} />
              <ImageDisplay title="Ảnh Đã Thay Đổi Kích Thước" imageState={resizedImage} isLoading={isLoading} />
            </div>
        </main>

        <footer className="text-center mt-10 py-4 border-t border-slate-700/50">
          <p className="text-sm text-slate-500">Ứng dụng được tạo ra bởi Hải Âu Sudo</p>
        </footer>
      </div>
    </div>
  );
};

interface ImageDisplayProps {
  title: string;
  imageState: { src: string | null; width: number; height: number };
  isLoading?: boolean;
}

const ImageDisplay: React.FC<ImageDisplayProps> = ({ title, imageState, isLoading = false }) => {
  const { src, width, height } = imageState;
  return (
    <div className="bg-slate-800/50 p-4 rounded-2xl shadow-2xl shadow-black/20 border border-slate-700/50 min-h-[300px] flex flex-col">
        <div className="flex justify-between items-center mb-3 px-2">
            <h3 className="text-xl font-bold text-slate-200">{title}</h3>
            {width > 0 && height > 0 && (
                <span className="text-sm font-mono bg-slate-700 text-cyan-300 px-2 py-1 rounded-md">{`${width} x ${height}`}</span>
            )}
        </div>
        <div className="flex-grow bg-black/20 rounded-lg flex items-center justify-center overflow-hidden p-2 relative">
            {isLoading && (
                <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center z-10">
                    <svg className="animate-spin h-10 w-10 text-sky-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                </div>
            )}
            {src ? (
                <img src={src} alt={title} className="max-w-full max-h-full object-contain" />
            ) : (
                <div className="text-slate-500 flex flex-col items-center">
                    <PhotoIcon className="w-16 h-16 mb-2" />
                    <span>{isLoading ? 'Đang tạo...' : 'Chưa có ảnh'}</span>
                </div>
            )}
        </div>
    </div>
  );
};


export default App;
