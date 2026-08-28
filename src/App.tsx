import React from 'react';
import { MapPin, FolderPlus, Sparkles, Navigation } from 'lucide-react';
import { usePlaceStore } from './store/usePlaceStore';

export default function App() {
  const { folders, selectedFolderId, selectFolder } = usePlaceStore();
  const selectedFolder = folders.find((f) => f.id === selectedFolderId);

  return (
    <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
      <header style={{ marginBottom: '2rem', borderBottom: '1px solid #334155', pb: '1rem' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#3b82f6' }}>
          <Navigation /> Travel Scrap & AI Planner
        </h1>
        <p style={{ color: '#94a3b8', marginTop: '0.5rem' }}>
          저장한 장소 폴더를 AI가 동선별로 묶어 여행 일정을 짜줍니다.
        </p>
      </header>

      <main style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '1.5rem' }}>
        {/* Sidebar: Folders */}
        <section style={{ background: '#1e293b', padding: '1.2rem', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.1rem' }}>내 저장 폴더</h3>
            <button style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer' }}>
              <FolderPlus size={20} />
            </button>
          </div>
          <ul style={{ listStyle: 'none' }}>
            {folders.map((folder) => (
              <li
                key={folder.id}
                onClick={() => selectFolder(folder.id)}
                style={{
                  padding: '0.75rem',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  marginBottom: '0.5rem',
                  background: folder.id === selectedFolderId ? '#334155' : 'transparent',
                  border: folder.id === selectedFolderId ? '1px solid #3b82f6' : '1px solid transparent',
                }}
              >
                <div style={{ fontWeight: 'bold' }}>{folder.name}</div>
                <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
                  {folder.country} • {folder.places.length}개 장소
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Content: Selected Folder Places & AI Planner */}
        <section style={{ background: '#1e293b', padding: '1.2rem', borderRadius: '12px' }}>
          {selectedFolder ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2>{selectedFolder.name}</h2>
                <button
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                    color: '#fff',
                    border: 'none',
                    padding: '0.6rem 1.2rem',
                    borderRadius: '8px',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={18} /> AI 일정 추천 받기
                </button>
              </div>

              <h3>저장된 장소 ({selectedFolder.places.length})</h3>
              <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {selectedFolder.places.map((place) => (
                  <div
                    key={place.id}
                    style={{
                      background: '#0f172a',
                      padding: '1rem',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <MapPin color="#ef4444" />
                    <div>
                      <div style={{ fontWeight: 'bold' }}>{place.name}</div>
                      <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>{place.category}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p>폴더를 선택해주세요.</p>
          )}
        </section>
      </main>
    </div>
  );
}
