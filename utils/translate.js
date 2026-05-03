import translate from 'google-translate-api-x';

/**
 * @param {string} text - текст для перевода
 * @param {string} from - исходный язык
 * @param {string} to - целевой язык 
 * @returns {Promise<string>} - переведённый текст
 */
export async function translateWord(text, from = 'en', to = 'ru') {
    try {
        const result = await translate(text, { from, to });
        return result.text;
    } catch (error) {
        console.error('Ошибка перевода:', error);
        throw new Error('Не удалось получить перевод');
    }
}