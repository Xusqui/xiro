import { renderSmallVerticalCard } from './ui-components.js?v=20260922172926';

export function getTabResponderHTML() {
    const types = [
        {
            color: '#8ab817',
            icon: 'fas fa-check-circle',
            title: _t('manual_player.answer.quiz.title'),
            text: _t('manual_player.answer.quiz.text'),
            placeholderId: 'img-quiz',
            imgSrc: './images/manual/img-quiz.webp',
            mascotImg: 'thinking.svg'
        },
        {
            color: '#10b981',
            icon: 'fas fa-image',
            title: _t('manual_player.answer.quiz_img.title'),
            text: _t('manual_player.answer.quiz_img.text'),
            placeholderId: 'img-quiz-img',
            imgSrc: './images/manual/img-quiz-img.webp',
            mascotImg: 'hello.svg'
        },
        {
            color: '#14b8a6',
            icon: 'fas fa-music',
            title: _t('manual_player.answer.quiz_music.title'),
            text: _t('manual_player.answer.quiz_music.text'),
            placeholderId: 'img-quiz-music',
            imgSrc: './images/manual/img-quiz-music.webp',
            mascotImg: 'party.svg'
        },
        {
            color: '#0ea5e9',
            icon: 'fas fa-poll',
            title: _t('manual_player.answer.survey.title'),
            text: _t('manual_player.answer.survey.text'),
            placeholderId: 'img-survey',
            imgSrc: './images/manual/img-survey.webp',
            mascotImg: 'cool.svg'
        },
        {
            color: '#b05baa',
            icon: 'fas fa-check-double',
            title: _t('manual_player.answer.multiple.title'),
            text: _t('manual_player.answer.multiple.text'),
            placeholderId: 'img-multiple',
            imgSrc: './images/manual/img-multiple.webp',
            mascotImg: 'disguise.svg'
        },
        {
            color: '#0369a1',
            icon: 'fas fa-square-poll-horizontal',
            title: _t('manual_player.answer.survey_multiple.title'),
            text: _t('manual_player.answer.survey_multiple.text'),
            placeholderId: 'img-survey-multiple',
            imgSrc: './images/manual/img-survey-multiple.webp',
            mascotImg: 'cool.svg'
        },
        {
            color: '#6366f1',
            icon: 'fas fa-cloud',
            title: _t('manual_player.answer.word_cloud.title'),
            text: _t('manual_player.answer.word_cloud.text'),
            placeholderId: 'img-word-cloud',
            imgSrc: './images/manual/img-word-cloud.webp',
            mascotImg: 'cool.svg'
        },
        {
            color: '#f59e0b',
            icon: 'fas fa-sort-numeric-up-alt',
            title: _t('manual_player.answer.numeric.title'),
            text: _t('manual_player.answer.numeric.text'),
            placeholderId: 'img-numeric',
            imgSrc: './images/manual/img-numeric.webp',
            mascotImg: 'nerd.svg'
        },
        {
            color: '#ec4899',
            icon: 'fas fa-list-ol',
            title: _t('manual_player.answer.order.title'),
            text: _t('manual_player.answer.order.text'),
            placeholderId: 'img-order',
            imgSrc: './images/manual/img-order.webp',
            mascotImg: 'worker.svg'
        },
        {
            color: '#ef4444',
            icon: 'fas fa-font',
            title: _t('manual_player.answer.scramble.title'),
            text: _t('manual_player.answer.scramble.text'),
            placeholderId: 'img-scramble',
            imgSrc: './images/manual/img-scramble.webp',
            mascotImg: 'angry.svg'
        },
        {
            color: '#f59e0b',
            icon: 'fas fa-link',
            title: _t('manual_player.answer.matching.title'),
            text: _t('manual_player.answer.matching.text'),
            placeholderId: 'img-matching',
            imgSrc: './images/manual/img-matching.webp',
            mascotImg: 'cooking.svg'
        },
        {
            color: '#6366f1',
            icon: 'fas fa-magnifying-glass',
            title: _t('manual_player.answer.word_search.title'),
            text: _t('manual_player.answer.word_search.text'),
            placeholderId: 'img-word-search',
            imgSrc: './images/manual/img-word-search.webp',
            mascotImg: 'searching.svg'
        },
        {
            color: '#10b981',
            icon: 'fas fa-i-cursor',
            title: _t('manual_player.answer.fill_blanks.title'),
            text: _t('manual_player.answer.fill_blanks.text'),
            placeholderId: 'img-fill-blanks',
            imgSrc: './images/manual/img-fill-blanks.webp',
            mascotImg: 'detective.svg'
        },
        {
            color: '#dc2626',
            icon: 'fas fa-location-dot',
            title: _t('manual_player.answer.hotspot.title'),
            text: _t('manual_player.answer.hotspot.text'),
            placeholderId: 'img-hotspot',
            imgSrc: './images/manual/img-hotspot.webp',
            mascotImg: 'pointing.svg'
        },
        {
            color: '#0d9488',
            icon: 'fas fa-chart-pie',
            title: _t('manual_player.answer.triangle.title'),
            text: _t('manual_player.answer.triangle.text'),
            placeholderId: 'img-triangle',
            imgSrc: './images/manual/img-triangle.webp',
            mascotImg: 'detective.svg'
        }
    ];

    const cardsHtml = types.map(t => renderSmallVerticalCard(t)).join('');

    return `
        <div class="mb-4 text-center">
            <h2 class="text-2xl font-bold text-white mb-2">${_t('manual_player.answer.section.title')}</h2>
            <p class="text-aubergine-200">${_t('manual_player.answer.section.subtitle')}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 anim-fade-in">${cardsHtml}</div>
    `;
}
