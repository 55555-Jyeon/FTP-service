import { useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { FolderPlus, X } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import styles from './style.module.scss';

export function FolderSidebar() {
  const folders = usePlaceStore((s) => s.folders);
  const selectedFolderId = usePlaceStore((s) => s.selectedFolderId);
  const selectFolder = usePlaceStore((s) => s.selectFolder);
  const addFolder = usePlaceStore((s) => s.addFolder);

  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');

  const closeForm = () => {
    setIsAdding(false);
    setName('');
    setCountry('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    addFolder(name.trim(), country.trim());
    closeForm();
  };

  return (
    <section className={styles.sidebar}>
      <div className={styles.head}>
        <h3>내 저장 폴더</h3>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={isAdding ? '폴더 추가 닫기' : '폴더 추가'}
          onClick={() => (isAdding ? closeForm() : setIsAdding(true))}
        >
          {isAdding ? <X size={20} /> : <FolderPlus size={20} />}
        </button>
      </div>

      {isAdding && (
        <form className={styles.form} onSubmit={handleSubmit}>
          <input
            autoFocus
            placeholder="폴더 이름 (예: 오사카 - 난바)"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
          <input placeholder="국가 (예: 일본)" value={country} maxLength={20} onChange={(e) => setCountry(e.target.value)} />
          <button type="submit" className={styles.submit} disabled={!name.trim()}>
            만들기
          </button>
        </form>
      )}

      {folders.length === 0 ? (
        <p className={styles.empty}>폴더를 만들어 가고 싶은 장소를 모아 보세요.</p>
      ) : (
        <ul className={styles.list}>
          {folders.map((folder) => (
            <li key={folder.id}>
              <button
                type="button"
                className={clsx(styles.item, { [styles.selected]: folder.id === selectedFolderId })}
                onClick={() => selectFolder(folder.id)}
              >
                <span className={styles.name}>{folder.name}</span>
                <span className={styles.meta}>
                  {folder.country ? `${folder.country} • ` : ''}
                  {folder.places.length}개 장소
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
