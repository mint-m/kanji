import type { Mock } from 'vitest';
import { api } from '../services/apiClient';
import { lookupKanji } from '../components/OriginWord/kanjiDataFilter';

vi.mock('../services/apiClient', () => ({ api: { get: vi.fn() } }));

const NAVER = {
  searchResult: [{
    handleEntry: '学', expAudioRead: 'ガク', expMeaningRead: 'まなぶ', expKoreanPron: '배울 학',
    frequencyAdd: 'JLPT 5^', meansCollector: [{ means: [] }],
  }],
};

describe('lookupKanji', () => {
  beforeEach(() => vi.clearAllMocks());

  it('같은 한자는 한 번만 조회한다', async () => {
    (api.get as Mock).mockResolvedValue(NAVER);
    const first = await lookupKanji('学');
    const second = await lookupKanji('学');
    expect(first).toEqual(expect.objectContaining({ kanji: '学', koreanPron: '배울 학', level: '5' }));
    expect(second).toBe(first);
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('조회에 실패하면 기억하지 않고 다음에 다시 묻는다', async () => {
    (api.get as Mock).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(NAVER);
    expect(await lookupKanji('生')).toBeNull();
    expect(await lookupKanji('生')).toEqual(expect.objectContaining({ kanji: '学' }));
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('JLPT에 없는 한자는 등급을 비운다', async () => {
    (api.get as Mock).mockResolvedValue({ searchResult: [{ ...NAVER.searchResult[0], handleEntry: '鬱', frequencyAdd: 'GRADE 7^NAMEYN 1' }] });
    expect(await lookupKanji('鬱')).toEqual(expect.objectContaining({ kanji: '鬱', level: '' }));
  });

  it('사전에 없는 한자 → null', async () => {
    (api.get as Mock).mockResolvedValue({ searchResult: [] });
    expect(await lookupKanji('蕎')).toBeNull();
  });
});
