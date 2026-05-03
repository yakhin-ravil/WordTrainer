import axios from 'axios';

const API_KEY = 'dict.1.1.20260328T190421Z.c3d36ffc5ce27ee7.522944e7fdc648fda94cd3b71d0d518dfbee19d0'; // замените на ваш реальный ключ
const API_URL = 'https://dictionary.yandex.net/api/v1/dicservice.json/lookup';

const STOP_WORDS = [
    'икра', 'эгг', 'яйцевой', 'яйценоскость',  // для egg    
];

/**
  @param {Array} translations
  @returns {Array}
 */
function filterTranslations(translations) {
    return translations
        .filter(t => {
            const text = t.text.toLowerCase();
        
            if (text === 'эгг') return false;
        
            if (STOP_WORDS.includes(text)) return false;
        
            if (text.length < 2 || text.length > 15) return false;
            return true;
        })
        .slice(0, 4); // оставляем не более 4 вариантов
}

/**
 * @param {string} word - слово для поиска
 * @returns {Promise<Array>} - массив значений с переводами и примерами
 */
export async function getDictionaryEntries(word) {
    try {
        const response = await axios.get(API_URL, {
            params: {
                key: API_KEY,
                lang: 'en-ru',
                text: word,
                ui: 'ru'
            },
            // 1. Добавляем заголовки, чтобы сервер не "пугался"
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json'
            },
            // 2. Устанавливаем таймаут (5 секунд), чтобы не ждать бесконечно
            timeout: 5000 
        });

        const data = response.data;
        if (!data.def || data.def.length === 0) {
            return [];
        }

        const translations = [];
        for (const def of data.def) {
            for (const tr of def.tr) {
                const meaning = {
                    text: tr.text,
                    partOfSpeech: def.pos,
                    examples: tr.ex?.map(ex => ex.text) || []
                };
                translations.push(meaning);
            }
        }

        return filterTranslations(translations);
    } catch (error) {
        // Логируем ошибку чуть подробнее, чтобы понимать контекст
        if (error.code === 'ECONNRESET') {
            console.error('Ошибка: Соединение было сброшено Яндексом. Попробуйте еще раз.');
        } else {
            console.error('Яндекс.Словарь ошибка:', error.message);
        }
        return [];
    }
}