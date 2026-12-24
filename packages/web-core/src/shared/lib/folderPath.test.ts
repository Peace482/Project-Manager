import { describe, it, expect } from 'vitest';
import { parentFolderPath } from './folderPath';

describe('parentFolderPath', () => {
  it('goes up a Windows folder without turning it into /', () => {
    expect(parentFolderPath('C:\\Users\\me')).toBe('C:\\Users');
    expect(parentFolderPath('C:\\Users\\me\\Projects')).toBe('C:\\Users\\me');
  });

  it('goes up to the drive root and stops there', () => {
    expect(parentFolderPath('C:\\Users')).toBe('C:\\');
    expect(parentFolderPath('C:\\')).toBe('C:\\');
  });

  it('ignores a trailing separator', () => {
    expect(parentFolderPath('C:\\Users\\me\\')).toBe('C:\\Users');
  });

  it('keeps Unix behaviour', () => {
    expect(parentFolderPath('/home/me/app')).toBe('/home/me');
    expect(parentFolderPath('/home')).toBe('/');
    expect(parentFolderPath('/')).toBe('/');
  });
});
