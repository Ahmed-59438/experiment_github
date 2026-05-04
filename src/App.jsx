import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Settings, Printer, Download, FileUp, Plus, Trash2, BookOpen } from 'lucide-react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import './index.css';

const DEFAULT_CONTENT = `
# Welcome to your Digital Product
This is a live preview. Start typing on the left, and see the results here.

## Features
- **Instant Formatting**: Markdown is parsed instantly.
- **Templates**: Switch between different layouts.
- **Export to PDF**: Print the final product directly.

> "The best way to predict the future is to invent it."
`.trim();

function App() {
  const [chapters, setChapters] = useState([{ id: 1, title: 'Chapter 1', content: DEFAULT_CONTENT }]);
  const [activeChapterId, setActiveChapterId] = useState(1);
  
  const [template, setTemplate] = useState('tpl-modern');
  const [showSettings, setShowSettings] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  // Settings State
  const [fontFamily, setFontFamily] = useState('Inter');
  const [backgroundPattern, setBackgroundPattern] = useState('bg-solid');
  const [primaryColor, setPrimaryColor] = useState('#3b82f6');
  const [pageMargin, setPageMargin] = useState(40);
  const [brandName, setBrandName] = useState('');
  
  // Feature State
  const [includeCover, setIncludeCover] = useState(true);
  const [includeCompletion, setIncludeCompletion] = useState(true);
  const [productType, setProductType] = useState('Course Module');

  // Cache of rendered SVGs: { [chapterId]: string (html) }
  const [renderedChapterHtml, setRenderedChapterHtml] = useState({});
  const renderCountRef = useRef(0);

  // Initialize Mermaid once
  useEffect(() => {
    mermaid.initialize({ 
      startOnLoad: false, 
      theme: template === 'tpl-dark' ? 'dark' : 'default',
      securityLevel: 'loose'
    });
  }, [template]);

  // Parse markdown + replace mermaid blocks with SVG asynchronously
  const buildChapterHtml = useCallback(async (chapter) => {
    let cleanContent = chapter.content;
    cleanContent = cleanContent.replace(/^={4,}\s*$/gm, '===');
    cleanContent = cleanContent.replace(/^[\-_~*+]{4,}\s*$/gm, '---');
    cleanContent = cleanContent.replace(/([^\w\s])\1{4,}/g, '$1$1$1');
    cleanContent = cleanContent.replace(/(<div[^>]*>)\s*([\s\S]*?)\s*(<\/div>)/gi, '$1\n\n$2\n\n$3');

    let rawHtml = marked.parse(cleanContent);
    let safeHtml = DOMPurify.sanitize(rawHtml, { ADD_ATTR: ['class'], FORCE_BODY: false });

    // Callout boxes
    safeHtml = safeHtml.replace(/<blockquote>\s*<p>(💡|⚠️)\s*([\s\S]*?)<\/blockquote>/gi, (match, icon, content) => {
      const type = icon === '💡' ? 'callout-info' : 'callout-warning';
      const cleanInner = content.trim().replace(/<\/p>$/, '');
      return `<div class="callout ${type}"><div class="callout-icon">${icon}</div><div class="callout-content"><p>${cleanInner}</p></div></div>`;
    });

    // Extract mermaid blocks and replace with rendered SVG
    const mermaidRegex = /<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g;
    const matches = [];
    let m;
    while ((m = mermaidRegex.exec(safeHtml)) !== null) {
      const decoded = m[1]
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      matches.push({ full: m[0], syntax: decoded });
    }

    for (const match of matches) {
      try {
        const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const { svg } = await mermaid.render(id, match.syntax);
        safeHtml = safeHtml.replace(match.full, `<div class="mermaid-diagram" style="text-align:center;margin:2rem 0;">${svg}</div>`);
      } catch (err) {
        console.warn('Mermaid render error:', err);
        safeHtml = safeHtml.replace(match.full, `<div class="mermaid-error">⚠️ Diagram error: ${err.message}</div>`);
      }
    }

    return safeHtml;
  }, []);

  // Re-build all chapter HTML whenever chapters or template change
  useEffect(() => {
    const currentRender = ++renderCountRef.current;
    const buildAll = async () => {
      const entries = await Promise.all(
        chapters.map(async (ch) => [ch.id, await buildChapterHtml(ch)])
      );
      // Only apply if no newer render has started
      if (currentRender === renderCountRef.current) {
        setRenderedChapterHtml(Object.fromEntries(entries));
      }
    };
    buildAll();
  }, [chapters, template, buildChapterHtml]);

  const handlePrint = () => {
    window.print();
  };

  const addChapter = () => {
    const newId = Date.now();
    setChapters([...chapters, { id: newId, title: `Section ${chapters.length + 1}`, content: '# New Section\n\nStart writing here...' }]);
    setActiveChapterId(newId);
  };

  const deleteChapter = (id, e) => {
    e.stopPropagation();
    if (chapters.length === 1) return; // Must have at least one chapter
    const newChapters = chapters.filter(c => c.id !== id);
    setChapters(newChapters);
    if (activeChapterId === id) {
      setActiveChapterId(newChapters[0].id);
    }
  };

  const updateActiveChapter = (newContent) => {
    setChapters(chapters.map(c => c.id === activeChapterId ? { ...c, content: newContent } : c));
  };
  
  const updateChapterTitle = (id, newTitle) => {
    setChapters(chapters.map(c => c.id === id ? { ...c, title: newTitle } : c));
  };

  const getCoverHtml = () => {
    const firstChapterContent = chapters[0].content;
    const titleMatch = firstChapterContent.match(/^#\s+(.+)$/m);
    const mainTitle = titleMatch ? titleMatch[1] : 'My Digital Product';

    return `
      <div class="cover-page">
        <div class="cover-content">
          <h5 class="cover-subtitle">${productType.toUpperCase()}</h5>
          <h1 class="cover-title">${mainTitle}</h1>
          <div class="cover-accent-line"></div>
        </div>
      </div>
    `;
  };

  // Synchronous fallback used only in print (mermaid SVGs are already in renderedChapterHtml)
  const getChapterHtml = (chapter) => renderedChapterHtml[chapter.id] || '<p style="opacity:0.4">Rendering...</p>';

  const getCompletionHtml = () => {
    return `
      <div class="completion-page">
        <div class="completion-content">
          <h1 class="completion-title">Congratulations!</h1>
          <p class="completion-text">You have successfully completed this ${productType}.</p>
          <p class="completion-subtext">Now it's time to take action and implement what you've learned.</p>
        </div>
      </div>
    `;
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    const items = e.dataTransfer.items;
    let newText = "";
    
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const file = items[i].getAsFile();
          if (file) {
             const text = await file.text();
             newText += text + "\n\n";
          }
        }
      }
    } else {
      const files = e.dataTransfer.files;
      for (let i = 0; i < files.length; i++) {
         const text = await files[i].text();
         newText += text + "\n\n";
      }
    }
    if (newText) {
      updateActiveChapter(activeChapter.content + (activeChapter.content.trim() ? "\n\n" : "") + newText.trim());
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    let newText = "";
    for (let i = 0; i < files.length; i++) {
      const text = await files[i].text();
      newText += text + "\n\n";
    }
    if (newText) {
      updateActiveChapter(activeChapter.content + (activeChapter.content.trim() ? "\n\n" : "") + newText.trim());
    }
  };

  const activeChapter = chapters.find(c => c.id === activeChapterId) || chapters[0];

  return (
    <div className="app-container" style={{
      '--preview-font-family': `'${fontFamily}', sans-serif`,
      '--preview-primary-color': primaryColor,
      '--preview-page-margin': `${pageMargin}px`
    }}>
      {/* Toolbar */}
      <header className="toolbar">
        <div className="toolbar-group">
          <h2 style={{ fontSize: '18px', fontWeight: 600 }}>Product Builder</h2>
        </div>
        
        <div className="toolbar-group">
          <select 
            className="select-input" 
            value={template} 
            onChange={(e) => setTemplate(e.target.value)}
          >
            <option value="tpl-modern">Modern E-Book</option>
            <option value="tpl-minimalist">Minimalist Cheat Sheet</option>
            <option value="tpl-dark">Dark Mode Course Module</option>
          </select>
          
          <label className="btn btn-outline" style={{ cursor: 'pointer' }}>
            <FileUp size={16} /> Upload Content
            <input 
              type="file" 
              multiple 
              onChange={handleFileUpload} 
              style={{ display: 'none' }} 
            />
          </label>
          
          <button 
            className="btn btn-outline" 
            onClick={() => setShowSettings(!showSettings)}
          >
            <Settings size={16} /> Settings
          </button>
          
          <button className="btn btn-primary" onClick={handlePrint}>
            <Download size={16} /> Export PDF
          </button>
        </div>
      </header>

      {/* Settings Dropdown */}
      {showSettings && (
        <div className="settings-panel">
          <h3 style={{ marginBottom: '16px', fontSize: '16px' }}>Appearance</h3>
          
          <div className="setting-row">
            <label>Font Family</label>
            <select 
              className="select-input"
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
            >
              <optgroup label="Modern Sans-Serif">
                <option value="Inter">Inter</option>
                <option value="Outfit">Outfit</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              </optgroup>
              <optgroup label="Elegant Serif">
                <option value="Playfair Display">Playfair Display</option>
                <option value="Lora">Lora</option>
                <option value="Merriweather">Merriweather</option>
              </optgroup>
              <optgroup label="Monospace / Tech">
                <option value="Fira Code">Fira Code</option>
                <option value="Courier New">Courier New</option>
              </optgroup>
            </select>
          </div>

          <div className="setting-row">
            <label>Background Pattern</label>
            <select 
              className="select-input"
              value={backgroundPattern}
              onChange={(e) => setBackgroundPattern(e.target.value)}
            >
              <option value="bg-solid">Solid Clean</option>
              <option value="bg-dot-matrix">Dot Matrix</option>
              <option value="bg-grid">Graph Grid</option>
              <option value="bg-diagonal-lines">Diagonal Lines</option>
            </select>
          </div>

          <div className="setting-row">
            <label>Primary Color</label>
            <input 
              type="color" 
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              style={{ width: '100%', height: '36px', cursor: 'pointer', padding: '0', border: 'none' }}
            />
          </div>

          <div className="setting-row">
            <label>Page Margin (px)</label>
            <input 
              type="range" 
              min="20" max="80" 
              value={pageMargin}
              onChange={(e) => setPageMargin(e.target.value)}
            />
          </div>

          <div className="setting-row">
            <label>Brand Watermark</label>
            <input 
              type="text" 
              className="select-input"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g. © 2026 MY BRAND"
            />
          </div>

          <hr style={{ margin: '16px 0', borderColor: 'var(--border-color)' }} />
          <h3 style={{ marginBottom: '16px', fontSize: '16px' }}>Features</h3>
          
          <div className="setting-row">
            <label>Product Type</label>
            <select 
              className="select-input"
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
            >
              <option value="Course Module">Course Module</option>
              <option value="E-Book">E-Book</option>
              <option value="Cheat Sheet">Cheat Sheet</option>
              <option value="Guide">Guide</option>
            </select>
          </div>

          <div className="setting-row" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ margin: 0 }}>Generate Cover Page</label>
            <input 
              type="checkbox" 
              checked={includeCover}
              onChange={(e) => setIncludeCover(e.target.checked)}
            />
          </div>

          <div className="setting-row" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ margin: 0 }}>Completion Page</label>
            <input 
              type="checkbox" 
              checked={includeCompletion}
              onChange={(e) => setIncludeCompletion(e.target.checked)}
            />
          </div>
        </div>
      )}

      {/* Workspace */}
      <main className="workspace">
        
        {/* Sidebar for Chapters */}
        <section className="sidebar-pane">
          <div className="sidebar-header">
            <span>Documents</span>
            <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={addChapter} title="Add New Section">
              <Plus size={16} />
            </button>
          </div>
          <div className="chapter-list">
            {chapters.map((chapter) => (
              <div 
                key={chapter.id} 
                className={`chapter-item ${activeChapterId === chapter.id ? 'active' : ''}`}
                onClick={() => setActiveChapterId(chapter.id)}
              >
                <BookOpen size={16} style={{ minWidth: '16px', marginRight: '8px', color: 'var(--text-secondary)' }} />
                <input 
                  type="text" 
                  className="chapter-input"
                  value={chapter.title}
                  onChange={(e) => updateChapterTitle(chapter.id, e.target.value)}
                  onClick={(e) => e.stopPropagation()} // Prevent selecting chapter when typing
                />
                {chapters.length > 1 && (
                  <button 
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }}
                    onClick={(e) => deleteChapter(chapter.id, e)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Editor Pane */}
        <section 
          className={`editor-pane ${isDragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={{ position: 'relative' }}
        >
          {isDragging && (
            <div className="drag-overlay">
              <FileUp size={48} />
              <p style={{ marginTop: '16px', fontWeight: 500 }}>Drop files here to append content</p>
            </div>
          )}
          <textarea 
            className="editor-textarea" 
            value={activeChapter.content}
            onChange={(e) => updateActiveChapter(e.target.value)}
            placeholder="Write your markdown here or drag and drop text files..."
            spellCheck="false"
          />
        </section>

        {/* Preview Pane */}
        <section className="preview-pane">
          {includeCover && (
            <div 
              className={`page-container ${template} ${backgroundPattern}`} 
              style={{ marginBottom: '40px' }}
              dangerouslySetInnerHTML={{ __html: getCoverHtml() }} 
            />
          )}
          
          {chapters.map((chapter) => (
            <div 
              key={chapter.id}
              className={`page-container ${template} ${backgroundPattern}`} 
              style={{ marginBottom: '40px', position: 'relative', paddingBottom: brandName ? '80px' : undefined }}
            >
              <div dangerouslySetInnerHTML={{ __html: getChapterHtml(chapter) }} />
              {brandName && <div className="brand-watermark">{brandName.toUpperCase()}</div>}
            </div>
          ))}

          {includeCompletion && (
            <div 
              className={`page-container ${template} ${backgroundPattern}`} 
              dangerouslySetInnerHTML={{ __html: getCompletionHtml() }} 
            />
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
