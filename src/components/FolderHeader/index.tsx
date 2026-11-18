import { useState, type FormEvent } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { usePlaceStore } from '../../store/usePlaceStore';
import type { Folder } from '../../types';
import styles from './style.module.scss';

interface FolderHeaderProps {
  folder: Folder;
}

export function FolderHeader({ folder }: FolderHeaderProps) {
  const renameFolder = usePlaceStore((s) => s.renameFolder);
  const removeFolder = usePlaceStore((s) => s.removeFolder);

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(folder.name);
  const [country, setCountry] = useState(folder.country);

  const startEdit = () => {
    setName(folder.name);
    setCountry(folder.country);
    setIsEditing(true);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    renameFolder(folder.id, name.trim(), country.trim());
    setIsEditing(false);
  };

  const handleRemove = () => {
    if (window.confirm(`'${folder.name}' 폴더와 저장된 장소 ${folder.places.length}곳을 삭제할까요?`)) {
      removeFolder(folder.id);
    }
  };

  if (isEditing) {
    return (
      <form className={styles.header} onSubmit={handleSubmit}>
        <div className={styles.fields}>
          <input autoFocus value={name} maxLength={40} aria-label="폴더 이름" onChange={(e) => setName(e.target.value)} />
          <input value={country} maxLength={20} aria-label="국가" placeholder="국가" onChange={(e) => setCountry(e.target.value)} />
        </div>
        <div className={styles.actions}>
          <button type="submit" className={styles.iconButton} aria-label="저장" disabled={!name.trim()}>
            <Check size={18} />
          </button>
          <button type="button" className={styles.iconButton} aria-label="취소" onClick={() => setIsEditing(false)}>
            <X size={18} />
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={styles.header}>
      <div>
        <h2>{folder.name}</h2>
        {folder.country && <p className={styles.country}>{folder.country}</p>}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.iconButton} aria-label="폴더 이름 변경" onClick={startEdit}>
          <Pencil size={18} />
        </button>
        <button type="button" className={styles.dangerButton} aria-label="폴더 삭제" onClick={handleRemove}>
          <Trash2 size={18} />
        </button>
      </div>
    </div>
  );
}
