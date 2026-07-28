export function calculateFsrs(rating, item, weights, desiredRetention) {
    const w = weights;
    let { stability, difficulty, lapses, state, lastReviewDate } = item;
    const now = new Date();
    
    // Вычисляем, сколько дней прошло с последнего повторения
    let elapsedDays = 0;
    if (lastReviewDate) {
        const diffTime = Math.abs(now - new Date(lastReviewDate));
        elapsedDays = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24)));
    }

    // Если карточка новая (первое повторение)
    if (lastReviewDate === null || stability === 0) {
        stability = w[rating - 1];
        difficulty = w[4] - w[5] * (rating - 3);
        state = rating === 1 ? 1 : 2;
    } else {
        // Если карточка уже повторялась ранее
        const retrievability = Math.exp(Math.log(0.9) * (elapsedDays / stability));

        // Обновление трудности
        let nextD = difficulty - w[6] * (rating - 3);
        // Возврат к среднему значению
        nextD = w[7] * w[4] + (1 - w[7]) * nextD;
        difficulty = Math.max(1, Math.min(10, nextD));

        // Обновление стабильности
        if (rating === 1) {
            // Если ответ неверный
            lapses += 1;
            state = 3;
            stability = w[12] * Math.pow(difficulty, -w[13]) * (Math.pow(stability + 1, w[14]) - 1) * Math.exp((1 - retrievability) * w[15]);
        } else {
            // Если ответ верный
            state = 2;
            const hardModifier = rating === 2 ? w[11] : 1.0;
            stability = stability * (1 + Math.exp(w[8]) * (11 - difficulty) * Math.pow(stability, -w[9]) * (Math.exp((1 - retrievability) * w[10]) - 1)) * hardModifier;
        }
    }

    // Расчет нового интервала на основе Desired Retention
    let nextInterval = Math.round(stability * (Math.log(desiredRetention) / Math.log(0.9)));
    nextInterval = Math.max(1, nextInterval);

    return {
        stability,
        difficulty,
        lapses,
        state,
        interval: nextInterval,
        lastReviewDate: now
    };
}