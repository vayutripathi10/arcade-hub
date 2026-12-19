/**
 * Sonora Music Engine for Arcade Hub
 * Ad-free YouTube player, queue manager, custom playlists, favorites & history.
 */

(function () {
    'use strict';

    // 0. FRAME GUARD: Never allow a second Sonora instance to boot inside #sonora-hub-frame or any iframe
    if (window.self !== window.top) {
        try {
            if (window.top && typeof window.top.handleSonoraRedirect === 'function') {
                window.top.handleSonoraRedirect(window.location.href);
                window.location.replace('about:blank');
                return;
            }
            if (window.top && window.top.document) {
                const parentOverlay = window.top.document.getElementById('sonora-hub-overlay');
                if (parentOverlay) {
                    parentOverlay.setAttribute('hidden', '');
                    const parentFrame = window.top.document.getElementById('sonora-hub-frame');
                    if (parentFrame) parentFrame.src = 'about:blank';
                    return;
                }
            }
            window.top.location.href = window.location.href;
        } catch (e) {
            try { window.top.location.href = window.location.href; } catch (_) {}
        }
        return;
    }

    // Unique Session Instance ID for Single-Player Enforcement across tabs/redirections
    const SONORA_INSTANCE_ID = 'sonora_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
    const SESSION_CLAIM_KEY = 'sonora_active_session_lock_v1';
    let sessionChannel = null;
    try {
        if (typeof BroadcastChannel !== 'undefined') {
            sessionChannel = new BroadcastChannel('sonora_single_session_v1');
        }
    } catch (e) {}

    // LocalStorage Keys
    const STORAGE_KEY = 'sonora-youtube-links';
    const ACTIVE_KEY = 'sonora-active-youtube';
    const QUEUE_KEY = 'sonora-youtube-queue';
    const AUDIO_QUEUE_KEY = 'sonora-audio-only-queue';
    const FAVORITES_KEY = 'sonora-favorites';
    const HISTORY_KEY = 'sonora-watch-history';
    const MODE_KEY = 'sonora-player-mode';
    const PLAYLISTS_KEY = 'sonora-custom-playlists';
    const CLEAN_INIT_KEY = 'sonora-clean-init-v2';
    const DEFAULT_SEED_KEY = 'sonora-default-seed-v8';

    const DEFAULT_SONGS = [
        {
            id: 'yt-RWqmC7oBPKA',
            videoId: 'RWqmC7oBPKA',
            category: 'Saloon Song',
            title: 'Saloon Song · Deluxe Pop Saloon | डिलक्स पॉप सैलून: Barber Shop Playlist | Saloon Playlist | Old Songs',
            thumbnail: 'https://i.ytimg.com/vi/RWqmC7oBPKA/hqdefault.jpg'
        },
        {
            id: 'yt-9nx09wvQvNE',
            videoId: '9nx09wvQvNE',
            category: 'Bus Driver Song',
            title: 'Bus Driver Song · Indian Bus Driver Playlist || Hindi Song || 90s Song',
            thumbnail: 'https://i.ytimg.com/vi/9nx09wvQvNE/hqdefault.jpg'
        },
        {
            id: 'yt-YwEKIl3qQzA',
            videoId: 'YwEKIl3qQzA',
            category: 'Road Trip Song',
            title: 'Road Trip Song · Non-Stop Road Trip Jukebox | Best Travelling Songs | Bollywood',
            thumbnail: 'https://i.ytimg.com/vi/YwEKIl3qQzA/hqdefault.jpg'
        },
        {
            id: 'yt-9uS3o5YOR1U',
            videoId: '9uS3o5YOR1U',
            category: '90s Song',
            title: '90s Song · Evergreen Hindi Songs | Bollywood 90s Classics',
            thumbnail: 'https://i.ytimg.com/vi/9uS3o5YOR1U/hqdefault.jpg'
        },
        {
            id: 'yt-BrIkUBI_37I',
            videoId: 'BrIkUBI_37I',
            category: 'Kabhi Yaadon Mein',
            title: 'Kabhi Yaadon Mein Aaun · Abhijeet | Divya Khosla | T-Series Pop Classic',
            thumbnail: 'https://i.ytimg.com/vi/BrIkUBI_37I/hqdefault.jpg'
        },
        {
            id: 'default-wYFZCoQ11jI',
            videoId: 'wYFZCoQ11jI',
            category: 'Hollywood',
            title: 'Hollywood · Top Trending Music on Spotify 2026 🍃 || Best Healing English Songs Playlist',
            thumbnail: 'https://i.ytimg.com/vi/wYFZCoQ11jI/hqdefault.jpg'
        },
        {
            id: 'yt-vgKdf8ktVtU',
            videoId: 'vgKdf8ktVtU',
            category: 'Honey Singh',
            title: 'Honey Singh · Yo Yo Honey Singh Hits & Latest Jukebox',
            thumbnail: 'https://i.ytimg.com/vi/vgKdf8ktVtU/hqdefault.jpg'
        },
        {
            id: 'yt-MlXTbqptX_8',
            videoId: 'MlXTbqptX_8',
            category: 'Satinder Sartaaj',
            title: 'Satinder Sartaaj · Hits & Best Punjabi Sufi Classics',
            thumbnail: 'https://i.ytimg.com/vi/MlXTbqptX_8/hqdefault.jpg'
        },
        {
            id: 'yt-F4zJDtieQtA',
            videoId: 'F4zJDtieQtA',
            category: 'Badshah',
            title: 'Badshah · Best Of Badshah Party Anthems (Proper Patola, Genda Phool, Mercy, Chull)',
            thumbnail: 'https://i.ytimg.com/vi/F4zJDtieQtA/hqdefault.jpg'
        },
        {
            id: 'yt-H4IRWXePhnU',
            videoId: 'H4IRWXePhnU',
            category: 'Karan Aujla',
            title: 'Karan Aujla · All Hits & New Punjabi Songs Collection',
            thumbnail: 'https://i.ytimg.com/vi/H4IRWXePhnU/hqdefault.jpg'
        },
        {
            id: 'yt-wfyJJBoSwio',
            videoId: 'wfyJJBoSwio',
            category: 'Karan Aujla',
            title: 'Karan Aujla · Best Of Karan Aujla Songs Jukebox',
            thumbnail: 'https://i.ytimg.com/vi/wfyJJBoSwio/hqdefault.jpg'
        },
        {
            id: 'yt-5bqOxLuJIq0',
            videoId: '5bqOxLuJIq0',
            category: 'Midnight Vibes',
            title: 'Midnight Vibes 🌙 · Hindi Chill & Emotional Late Night Playlist',
            thumbnail: 'https://i.ytimg.com/vi/5bqOxLuJIq0/hqdefault.jpg'
        }
    ];

    const DEFAULT_CURATED_LIBRARIES = [
        {
            id: 'default-saloon-song',
            name: 'Saloon Song',
            videos: [{ ...DEFAULT_SONGS[0] }]
        },
        {
            id: 'default-bus-driver-song',
            name: 'Bus Driver Song',
            videos: [{ ...DEFAULT_SONGS[1] }]
        },
        {
            id: 'default-road-trip-song',
            name: 'Road Trip Song',
            videos: [{ ...DEFAULT_SONGS[2] }]
        },
        {
            id: 'default-90s-song',
            name: '90s Song',
            videos: [{ ...DEFAULT_SONGS[3] }]
        },
        {
            id: 'default-kabhi-yaadon-mein',
            name: 'Kabhi Yaadon Mein',
            videos: [{ ...DEFAULT_SONGS[4] }]
        },
        {
            id: 'default-hollywood',
            name: 'Hollywood',
            videos: [{ ...DEFAULT_SONGS[5] }]
        },
        {
            id: 'default-mc-square',
            name: 'MC Square',
            videos: []
        },
        {
            id: 'default-honey-singh',
            name: 'Honey Singh',
            videos: [{ ...DEFAULT_SONGS[6] }]
        },
        {
            id: 'default-satinder-sartaaj',
            name: 'Satinder Sartaaj',
            videos: [{ ...DEFAULT_SONGS[7] }]
        },
        {
            id: 'default-badshah',
            name: 'Badshah',
            videos: [{ ...DEFAULT_SONGS[8] }]
        },
        {
        id: "default-karan-aujla",
        name: "Karan Aujla Hits",
        videos: [
                {
                        id: "yt-LK7-_dgAVQE",
                        videoId: "LK7-_dgAVQE",
                        category: "Karan Aujla Hits",
                        title: "Tauba Tauba · Bad Newz | Karan Aujla | Vicky Kaushal",
                        thumbnail: "https://i.ytimg.com/vi/LK7-_dgAVQE/hqdefault.jpg"
                },
                {
                        id: "yt-cWMxCE2HTag",
                        videoId: "cWMxCE2HTag",
                        category: "Karan Aujla Hits",
                        title: "Softly · Karan Aujla | Ikky | Making Memories",
                        thumbnail: "https://i.ytimg.com/vi/cWMxCE2HTag/hqdefault.jpg"
                },
                {
                        id: "yt-wGiaxBbGQk4",
                        videoId: "wGiaxBbGQk4",
                        category: "Karan Aujla Hits",
                        title: "Winning Speech · Karan Aujla | Latest Punjabi Hit",
                        thumbnail: "https://i.ytimg.com/vi/wGiaxBbGQk4/hqdefault.jpg"
                },
                {
                        id: "yt-k85UB5b6pJU",
                        videoId: "k85UB5b6pJU",
                        category: "Karan Aujla Hits",
                        title: "Admirin' You · Karan Aujla | Ikky | Making Memories",
                        thumbnail: "https://i.ytimg.com/vi/k85UB5b6pJU/hqdefault.jpg"
                },
                {
                        id: "yt-BtQp2U6hJII",
                        videoId: "BtQp2U6hJII",
                        category: "Karan Aujla Hits",
                        title: "White Brown Black · Avvy Sra | Karan Aujla | Jaani",
                        thumbnail: "https://i.ytimg.com/vi/BtQp2U6hJII/hqdefault.jpg"
                },
                {
                        id: "yt-4DfVxVeqk2o",
                        videoId: "4DfVxVeqk2o",
                        category: "Karan Aujla Hits",
                        title: "52 Bars · Karan Aujla | Ikky | Four You EP",
                        thumbnail: "https://i.ytimg.com/vi/4DfVxVeqk2o/hqdefault.jpg"
                },
                {
                        id: "yt-fRJ03btNsao",
                        videoId: "fRJ03btNsao",
                        category: "Karan Aujla Hits",
                        title: "Bachke Bachke · Karan Aujla | Ikky | Punjabi Smash Hit",
                        thumbnail: "https://i.ytimg.com/vi/fRJ03btNsao/hqdefault.jpg"
                },
                {
                        id: "yt-rXoReWNm8Zo",
                        videoId: "rXoReWNm8Zo",
                        category: "Karan Aujla Hits",
                        title: "Antidote · Karan Aujla | Making Memories",
                        thumbnail: "https://i.ytimg.com/vi/rXoReWNm8Zo/hqdefault.jpg"
                },
                {
                        id: "yt-CeFQO9MQNqs",
                        videoId: "CeFQO9MQNqs",
                        category: "Karan Aujla Hits",
                        title: "Players · Badshah X Karan Aujla",
                        thumbnail: "https://i.ytimg.com/vi/CeFQO9MQNqs/hqdefault.jpg"
                },
                {
                        id: "yt-au5uNkCKzaY",
                        videoId: "au5uNkCKzaY",
                        category: "Karan Aujla Hits",
                        title: "God Damn · Badshah X Karan Aujla | Ek Tha Raja",
                        thumbnail: "https://i.ytimg.com/vi/au5uNkCKzaY/hqdefault.jpg"
                },
                {
                        id: "yt-2sAzb3kraoQ",
                        videoId: "2sAzb3kraoQ",
                        category: "Karan Aujla Hits",
                        title: "Mexico Koka · Karan Aujla | Mahira Sharma",
                        thumbnail: "https://i.ytimg.com/vi/2sAzb3kraoQ/hqdefault.jpg"
                },
                {
                        id: "yt-o9PY6NsB3_E",
                        videoId: "o9PY6NsB3_E",
                        category: "Karan Aujla Hits",
                        title: "Chitta Kurta · Karan Aujla feat. Gurlez Akhtar",
                        thumbnail: "https://i.ytimg.com/vi/o9PY6NsB3_E/hqdefault.jpg"
                },
                {
                        id: "yt-6Pd-3nvYDRk",
                        videoId: "6Pd-3nvYDRk",
                        category: "Karan Aujla Hits",
                        title: "Don't Look · Karan Aujla | Rupan Bal | Jay Trak",
                        thumbnail: "https://i.ytimg.com/vi/6Pd-3nvYDRk/hqdefault.jpg"
                },
                {
                        id: "yt-H4IRWXePhnU",
                        videoId: "H4IRWXePhnU",
                        category: "Karan Aujla Hits",
                        title: "Karan Aujla · All Hits & New Punjabi Songs Collection",
                        thumbnail: "https://i.ytimg.com/vi/H4IRWXePhnU/hqdefault.jpg"
                },
                {
                        id: "yt-wfyJJBoSwio",
                        videoId: "wfyJJBoSwio",
                        category: "Karan Aujla Hits",
                        title: "Best Of Karan Aujla · Non-Stop Jukebox",
                        thumbnail: "https://i.ytimg.com/vi/wfyJJBoSwio/hqdefault.jpg"
                }
        ]
},
        {
            id: 'default-midnight-vibes',
            name: 'Midnight Vibes',
            videos: [{ ...DEFAULT_SONGS[11] }]
        }
    ];

    // Spotify-Style Curated Audio Collections (Exclusive to Pure Audio Mode — 100% Verified Embeddable & Thumbnail-Validated)
    const AUDIO_CURATED_COLLECTIONS = [
        {
            id: 'audio-trending-now',
            name: '🔥 Trending Now',
            group: 'trending',
            videos: [
                { id: 'yt-roz9sXFkTuE', videoId: 'roz9sXFkTuE', category: 'Trending Audio', title: 'Aaj Ki Raat · Stree 2 | Sachin-Jigar, Madhubanti Bagchi', thumbnail: 'https://i.ytimg.com/vi/roz9sXFkTuE/hqdefault.jpg' },
                { id: 'yt-LK7-_dgAVQE', videoId: 'LK7-_dgAVQE', category: 'Trending Audio', title: 'Tauba Tauba · Bad Newz | Karan Aujla', thumbnail: 'https://i.ytimg.com/vi/LK7-_dgAVQE/hqdefault.jpg' },
                { id: 'yt-hOHKltAiKXQ', videoId: 'hOHKltAiKXQ', category: 'Trending Audio', title: 'Big Dawgs · Hanumankind | Prod. Kalmi', thumbnail: 'https://i.ytimg.com/vi/hOHKltAiKXQ/hqdefault.jpg' },
                { id: 'yt-iAIBF2ngbWY', videoId: 'iAIBF2ngbWY', category: 'Trending Audio', title: 'Pehle Bhi Main · Animal | Vishal Mishra, Raj Shekhar', thumbnail: 'https://i.ytimg.com/vi/iAIBF2ngbWY/hqdefault.jpg' },
                { id: 'yt-VAdGW7QDJiU', videoId: 'VAdGW7QDJiU', category: 'Trending Audio', title: 'Chaleya · Jawan | Arijit Singh, Shilpa Rao', thumbnail: 'https://i.ytimg.com/vi/VAdGW7QDJiU/hqdefault.jpg' },
                { id: 'yt-RLzC55ai0eo', videoId: 'RLzC55ai0eo', category: 'Trending Audio', title: 'Heeriye · Jasleen Royal ft. Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg' },
                { id: 'yt-k3ijQJjUbTs', videoId: 'k3ijQJjUbTs', category: 'Trending Audio', title: 'Soulmate · Badshah X Arijit Singh (Ek Tha Raja)', thumbnail: 'https://i.ytimg.com/vi/k3ijQJjUbTs/hqdefault.jpg' },
                { id: 'yt-XTp5jaRU3Ws', videoId: 'XTp5jaRU3Ws', category: 'Trending Audio', title: 'Wavy · Karan Aujla (Official Audio)', thumbnail: 'https://i.ytimg.com/vi/XTp5jaRU3Ws/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-most-viewed',
            name: '🏆 Most Streamed Hits',
            group: 'most-viewed',
            videos: [
                { id: 'yt-BddP6PYo2gs', videoId: 'BddP6PYo2gs', category: 'Most Streamed', title: 'Kesariya · Brahmāstra | Arijit Singh, Pritam', thumbnail: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg' },
                { id: 'yt-gvyUuxdRdR4', videoId: 'gvyUuxdRdR4', category: 'Most Streamed', title: 'Raataan Lambiyan · Shershaah | Jubin Nautiyal, Asees Kaur', thumbnail: 'https://i.ytimg.com/vi/gvyUuxdRdR4/hqdefault.jpg' },
                { id: 'yt-Umqb9KENgmk', videoId: 'Umqb9KENgmk', category: 'Most Streamed', title: 'Tum Hi Ho · Aashiqui 2 | Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg' },
                { id: 'yt-BBAyRBTfsOU', videoId: 'BBAyRBTfsOU', category: 'Most Streamed', title: 'Vaaste · Dhvani Bhanushali & Nikhil D’Souza', thumbnail: 'https://i.ytimg.com/vi/BBAyRBTfsOU/hqdefault.jpg' },
                { id: 'yt-YxWlaYCA8MU', videoId: 'YxWlaYCA8MU', category: 'Most Streamed', title: 'Jhoome Jo Pathaan · Arijit Singh, Vishal-Sheykhar', thumbnail: 'https://i.ytimg.com/vi/YxWlaYCA8MU/hqdefault.jpg' },
                { id: 'yt-jHNNMj5bNQw', videoId: 'jHNNMj5bNQw', category: 'Most Streamed', title: 'Kabira · Yeh Jawaani Hai Deewani | Pritam', thumbnail: 'https://i.ytimg.com/vi/jHNNMj5bNQw/hqdefault.jpg' },
                { id: 'yt-JGwWNGJdvx8', videoId: 'JGwWNGJdvx8', category: 'Most Streamed', title: 'Shape of You · Ed Sheeran', thumbnail: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg' },
                { id: 'yt-kJQP7kiw5Fk', videoId: 'kJQP7kiw5Fk', category: 'Most Streamed', title: 'Despacito · Luis Fonsi ft. Daddy Yankee', thumbnail: 'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-latest-releases',
            name: '🆕 Latest Releases',
            group: 'latest',
            videos: [
                { id: 'yt-XTp5jaRU3Ws', videoId: 'XTp5jaRU3Ws', category: 'Latest Audio', title: 'Wavy · Karan Aujla (Latest Punjabi Hit)', thumbnail: 'https://i.ytimg.com/vi/XTp5jaRU3Ws/hqdefault.jpg' },
                { id: 'yt-4tywp83zkmk', videoId: '4tywp83zkmk', category: 'Latest Audio', title: 'Cheques · Shubh (Still Rollin)', thumbnail: 'https://i.ytimg.com/vi/4tywp83zkmk/hqdefault.jpg' },
                { id: 'yt-eVli-tstM5E', videoId: 'eVli-tstM5E', category: 'Latest Audio', title: 'Espresso · Sabrina Carpenter', thumbnail: 'https://i.ytimg.com/vi/eVli-tstM5E/hqdefault.jpg' },
                { id: 'yt-G7KNmW9a75Y', videoId: 'G7KNmW9a75Y', category: 'Latest Audio', title: 'Flowers · Miley Cyrus', thumbnail: 'https://i.ytimg.com/vi/G7KNmW9a75Y/hqdefault.jpg' },
                { id: 'yt-wGiaxBbGQk4', videoId: 'wGiaxBbGQk4', category: 'Latest Audio', title: 'Winning Speech · Karan Aujla & Mxrci', thumbnail: 'https://i.ytimg.com/vi/wGiaxBbGQk4/hqdefault.jpg' },
                { id: 'yt-rXoReWNm8Zo', videoId: 'rXoReWNm8Zo', category: 'Latest Audio', title: 'Antidote · Karan Aujla (Making Memories)', thumbnail: 'https://i.ytimg.com/vi/rXoReWNm8Zo/hqdefault.jpg' },
                { id: 'yt-roz9sXFkTuE', videoId: 'roz9sXFkTuE', category: 'Latest Audio', title: 'Aaj Ki Raat · Stree 2 | Sachin-Jigar', thumbnail: 'https://i.ytimg.com/vi/roz9sXFkTuE/hqdefault.jpg' },
                { id: 'yt-LK7-_dgAVQE', videoId: 'LK7-_dgAVQE', category: 'Latest Audio', title: 'Tauba Tauba · Bad Newz | Karan Aujla', thumbnail: 'https://i.ytimg.com/vi/LK7-_dgAVQE/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-artist-arijit',
            name: '🎤 Arijit Singh Essentials',
            group: 'artists',
            videos: [
                { id: 'yt-BddP6PYo2gs', videoId: 'BddP6PYo2gs', category: 'Arijit Singh', title: 'Kesariya · Brahmāstra | Arijit Singh, Pritam', thumbnail: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg' },
                { id: 'yt-VAdGW7QDJiU', videoId: 'VAdGW7QDJiU', category: 'Arijit Singh', title: 'Chaleya · Jawan | Arijit Singh, Shilpa Rao', thumbnail: 'https://i.ytimg.com/vi/VAdGW7QDJiU/hqdefault.jpg' },
                { id: 'yt-RLzC55ai0eo', videoId: 'RLzC55ai0eo', category: 'Arijit Singh', title: 'Heeriye · Jasleen Royal ft. Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg' },
                { id: 'yt-k3ijQJjUbTs', videoId: 'k3ijQJjUbTs', category: 'Arijit Singh', title: 'Soulmate · Badshah X Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/k3ijQJjUbTs/hqdefault.jpg' },
                { id: 'yt-Umqb9KENgmk', videoId: 'Umqb9KENgmk', category: 'Arijit Singh', title: 'Tum Hi Ho · Aashiqui 2 | Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg' },
                { id: 'yt-YxWlaYCA8MU', videoId: 'YxWlaYCA8MU', category: 'Arijit Singh', title: 'Jhoome Jo Pathaan · Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/YxWlaYCA8MU/hqdefault.jpg' },
                { id: 'yt-fdubeMFwuGs', videoId: 'fdubeMFwuGs', category: 'Arijit Singh', title: 'Ilahi · Yeh Jawaani Hai Deewani | Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/fdubeMFwuGs/hqdefault.jpg' },
                { id: 'yt-cYOB941gyXI', videoId: 'cYOB941gyXI', category: 'Arijit Singh', title: 'Hawayein · Jab Harry Met Sejal | Arijit Singh, Pritam', thumbnail: 'https://i.ytimg.com/vi/cYOB941gyXI/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-artist-aujla',
            name: '🎤 Karan Aujla Studio',
            group: 'artists',
            videos: [
                { id: 'yt-cWMxCE2HTag', videoId: 'cWMxCE2HTag', category: 'Karan Aujla', title: 'Softly · Karan Aujla & Ikky (Making Memories)', thumbnail: 'https://i.ytimg.com/vi/cWMxCE2HTag/hqdefault.jpg' },
                { id: 'yt-XTp5jaRU3Ws', videoId: 'XTp5jaRU3Ws', category: 'Karan Aujla', title: 'Wavy · Karan Aujla', thumbnail: 'https://i.ytimg.com/vi/XTp5jaRU3Ws/hqdefault.jpg' },
                { id: 'yt-wGiaxBbGQk4', videoId: 'wGiaxBbGQk4', category: 'Karan Aujla', title: 'Winning Speech · Karan Aujla & Mxrci', thumbnail: 'https://i.ytimg.com/vi/wGiaxBbGQk4/hqdefault.jpg' },
                { id: 'yt-BtQp2U6hJII', videoId: 'BtQp2U6hJII', category: 'Karan Aujla', title: 'White Brown Black · Avvy Sra & Karan Aujla', thumbnail: 'https://i.ytimg.com/vi/BtQp2U6hJII/hqdefault.jpg' },
                { id: 'yt-k85UB5b6pJU', videoId: 'k85UB5b6pJU', category: 'Karan Aujla', title: 'Admirin’ You · Karan Aujla & Ikky', thumbnail: 'https://i.ytimg.com/vi/k85UB5b6pJU/hqdefault.jpg' },
                { id: 'yt-aFWDOFg7X2A', videoId: 'aFWDOFg7X2A', category: 'Karan Aujla', title: 'On Top · Karan Aujla', thumbnail: 'https://i.ytimg.com/vi/aFWDOFg7X2A/hqdefault.jpg' },
                { id: 'yt-4DfVxVeqk2o', videoId: '4DfVxVeqk2o', category: 'Karan Aujla', title: '52 Bars · Karan Aujla & Ikky', thumbnail: 'https://i.ytimg.com/vi/4DfVxVeqk2o/hqdefault.jpg' },
                { id: 'yt-fRJ03btNsao', videoId: 'fRJ03btNsao', category: 'Karan Aujla', title: 'Bachke Bachke · Karan Aujla & Ikky', thumbnail: 'https://i.ytimg.com/vi/fRJ03btNsao/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-artist-punjabi',
            name: '🎤 Diljit & Punjabi Legends',
            group: 'artists',
            videos: [
                { id: 'yt-dCmp56tSSmA', videoId: 'dCmp56tSSmA', category: 'Punjabi Pop', title: 'Born To Shine · Diljit Dosanjh (G.O.A.T)', thumbnail: 'https://i.ytimg.com/vi/dCmp56tSSmA/hqdefault.jpg' },
                { id: 'yt-cl0a3i2wFcc', videoId: 'cl0a3i2wFcc', category: 'Punjabi Pop', title: 'G.O.A.T. · Diljit Dosanjh', thumbnail: 'https://i.ytimg.com/vi/cl0a3i2wFcc/hqdefault.jpg' },
                { id: 'yt-M8vDwlHigJA', videoId: 'M8vDwlHigJA', category: 'Punjabi Pop', title: 'GOAT · Sidhu Moose Wala (Moosetape)', thumbnail: 'https://i.ytimg.com/vi/M8vDwlHigJA/hqdefault.jpg' },
                { id: 'yt-6xoB4ZiKKn0', videoId: '6xoB4ZiKKn0', category: 'Punjabi Pop', title: 'The Last Ride · Sidhu Moose Wala', thumbnail: 'https://i.ytimg.com/vi/6xoB4ZiKKn0/hqdefault.jpg' },
                { id: 'yt-MlXTbqptX_8', videoId: 'MlXTbqptX_8', category: 'Satinder Sartaaj', title: 'Satinder Sartaaj · Sufi Classics & Hits', thumbnail: 'https://i.ytimg.com/vi/MlXTbqptX_8/hqdefault.jpg' },
                { id: 'yt-NbyHNASFi6U', videoId: 'NbyHNASFi6U', category: 'Honey Singh', title: 'Blue Eyes · Yo Yo Honey Singh', thumbnail: 'https://i.ytimg.com/vi/NbyHNASFi6U/hqdefault.jpg' },
                { id: 'yt-PqFMFVcCZgI', videoId: 'PqFMFVcCZgI', category: 'Honey Singh', title: 'Brown Rang · Yo Yo Honey Singh', thumbnail: 'https://i.ytimg.com/vi/PqFMFVcCZgI/hqdefault.jpg' },
                { id: 'yt-NTHz9ephYTw', videoId: 'NTHz9ephYTw', category: 'Badshah', title: 'Kar Gayi Chull · Badshah, Neha Kakkar', thumbnail: 'https://i.ytimg.com/vi/NTHz9ephYTw/hqdefault.jpg' },
                { id: 'yt-8LZgzAZ2lpQ', videoId: '8LZgzAZ2lpQ', category: 'Badshah', title: 'Abhi Toh Party Shuru Hui Hai · Badshah', thumbnail: 'https://i.ytimg.com/vi/8LZgzAZ2lpQ/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-mood-midnight',
            name: '🌙 Midnight Lo-Fi & Chill',
            group: 'moods',
            videos: [
                { id: 'yt-sElE_BfQ67s', videoId: 'sElE_BfQ67s', category: 'Midnight Chill', title: 'Apocalypse · Cigarettes After Sex', thumbnail: 'https://i.ytimg.com/vi/sElE_BfQ67s/hqdefault.jpg' },
                { id: 'yt-vGJTaP6anOU', videoId: 'vGJTaP6anOU', category: 'Midnight Chill', title: 'Can’t Help Falling In Love · Elvis Presley', thumbnail: 'https://i.ytimg.com/vi/vGJTaP6anOU/hqdefault.jpg' },
                { id: 'yt-5bqOxLuJIq0', videoId: '5bqOxLuJIq0', category: 'Midnight Chill', title: 'Midnight Vibes 🌙 · Hindi Chill & Emotional Late Night Mix', thumbnail: 'https://i.ytimg.com/vi/5bqOxLuJIq0/hqdefault.jpg' },
                { id: 'yt-gvyUuxdRdR4', videoId: 'gvyUuxdRdR4', category: 'Midnight Chill', title: 'Raataan Lambiyan · Shershaah', thumbnail: 'https://i.ytimg.com/vi/gvyUuxdRdR4/hqdefault.jpg' },
                { id: 'yt-iAIBF2ngbWY', videoId: 'iAIBF2ngbWY', category: 'Midnight Chill', title: 'Pehle Bhi Main · Vishal Mishra', thumbnail: 'https://i.ytimg.com/vi/iAIBF2ngbWY/hqdefault.jpg' },
                { id: 'yt-cYOB941gyXI', videoId: 'cYOB941gyXI', category: 'Midnight Chill', title: 'Hawayein · Arijit Singh, Pritam', thumbnail: 'https://i.ytimg.com/vi/cYOB941gyXI/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-mood-roadtrip',
            name: '🚗 Long Drive & Road Trip',
            group: 'moods',
            videos: [
                { id: 'yt-fdubeMFwuGs', videoId: 'fdubeMFwuGs', category: 'Road Trip Audio', title: 'Ilahi · Yeh Jawaani Hai Deewani | Arijit Singh', thumbnail: 'https://i.ytimg.com/vi/fdubeMFwuGs/hqdefault.jpg' },
                { id: 'yt-jHNNMj5bNQw', videoId: 'jHNNMj5bNQw', category: 'Road Trip Audio', title: 'Kabira · Yeh Jawaani Hai Deewani', thumbnail: 'https://i.ytimg.com/vi/jHNNMj5bNQw/hqdefault.jpg' },
                { id: 'yt-II2EO3Nw4m0', videoId: 'II2EO3Nw4m0', category: 'Road Trip Audio', title: 'Badtameez Dil · Yeh Jawaani Hai Deewani', thumbnail: 'https://i.ytimg.com/vi/II2EO3Nw4m0/hqdefault.jpg' },
                { id: 'yt-7VppHj0Rue0', videoId: '7VppHj0Rue0', category: 'Road Trip Audio', title: 'Udd Jaa Kaale Kaava · Gadar 2 | Udit Narayan, Alka Yagnik', thumbnail: 'https://i.ytimg.com/vi/7VppHj0Rue0/hqdefault.jpg' },
                { id: 'yt-YwEKIl3qQzA', videoId: 'YwEKIl3qQzA', category: 'Road Trip Audio', title: 'Non-Stop Bollywood Road Trip Audio Jukebox', thumbnail: 'https://i.ytimg.com/vi/YwEKIl3qQzA/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-mood-90s-retro',
            name: '📻 90s Evergreen & Retro',
            group: 'moods',
            videos: [
                { id: 'yt-9uS3o5YOR1U', videoId: '9uS3o5YOR1U', category: '90s Evergreen', title: '90s Evergreen Hindi Classics · Bollywood Golden Hits', thumbnail: 'https://i.ytimg.com/vi/9uS3o5YOR1U/hqdefault.jpg' },
                { id: 'yt-RWqmC7oBPKA', videoId: 'RWqmC7oBPKA', category: '90s Nostalgia', title: 'Deluxe Pop Saloon · Classic 90s Hindi Playlist', thumbnail: 'https://i.ytimg.com/vi/RWqmC7oBPKA/hqdefault.jpg' },
                { id: 'yt-BrIkUBI_37I', videoId: 'BrIkUBI_37I', category: '90s Pop Classic', title: 'Kabhi Yaadon Mein Aaun · Abhijeet | Divya Khosla', thumbnail: 'https://i.ytimg.com/vi/BrIkUBI_37I/hqdefault.jpg' },
                { id: 'yt-xWi8nDUjHGA', videoId: 'xWi8nDUjHGA', category: '90s Remix', title: 'Dil Chori · Yo Yo Honey Singh (Hans Raj Hans Tribute)', thumbnail: 'https://i.ytimg.com/vi/xWi8nDUjHGA/hqdefault.jpg' },
                { id: 'yt-vGJTaP6anOU', videoId: 'vGJTaP6anOU', category: 'Retro Classics', title: 'Can’t Help Falling In Love · Elvis Presley', thumbnail: 'https://i.ytimg.com/vi/vGJTaP6anOU/hqdefault.jpg' }
            ]
        },
        {
            id: 'audio-mood-global-pop',
            name: '🌍 Global English Anthems',
            group: 'moods',
            videos: [
                { id: 'yt-4NRXx6U8ABQ', videoId: '4NRXx6U8ABQ', category: 'Global Pop', title: 'Blinding Lights · The Weeknd', thumbnail: 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg' },
                { id: 'yt-kTJczUoc26U', videoId: 'kTJczUoc26U', category: 'Global Pop', title: 'STAY · The Kid LAROI, Justin Bieber', thumbnail: 'https://i.ytimg.com/vi/kTJczUoc26U/hqdefault.jpg' },
                { id: 'yt-YykjpeuMNEk', videoId: 'YykjpeuMNEk', category: 'Global Pop', title: 'Hymn For The Weekend · Coldplay', thumbnail: 'https://i.ytimg.com/vi/YykjpeuMNEk/hqdefault.jpg' },
                { id: 'yt-2LBBaD1aQuw', videoId: '2LBBaD1aQuw', category: 'Global Pop', title: 'Something Just Like This · The Chainsmokers & Coldplay', thumbnail: 'https://i.ytimg.com/vi/2LBBaD1aQuw/hqdefault.jpg' },
                { id: 'yt-RgKAFK5djSk', videoId: 'RgKAFK5djSk', category: 'Global Pop', title: 'See You Again · Wiz Khalifa ft. Charlie Puth', thumbnail: 'https://i.ytimg.com/vi/RgKAFK5djSk/hqdefault.jpg' },
                { id: 'yt-JGwWNGJdvx8', videoId: 'JGwWNGJdvx8', category: 'Global Pop', title: 'Shape of You · Ed Sheeran', thumbnail: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg' },
                { id: 'yt-eVli-tstM5E', videoId: 'eVli-tstM5E', category: 'Global Pop', title: 'Espresso · Sabrina Carpenter', thumbnail: 'https://i.ytimg.com/vi/eVli-tstM5E/hqdefault.jpg' },
                { id: 'yt-G7KNmW9a75Y', videoId: 'G7KNmW9a75Y', category: 'Global Pop', title: 'Flowers · Miley Cyrus', thumbnail: 'https://i.ytimg.com/vi/G7KNmW9a75Y/hqdefault.jpg' },
                { id: 'yt-hOHKltAiKXQ', videoId: 'hOHKltAiKXQ', category: 'Global Hip-Hop', title: 'Big Dawgs · Hanumankind', thumbnail: 'https://i.ytimg.com/vi/hOHKltAiKXQ/hqdefault.jpg' }
            ]
        }
    ];

    const FALLBACK_THUMB_SVG =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">' +
            '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#2e1065"/><stop offset="100%" stop-color="#0f172a"/>' +
            '</linearGradient></defs>' +
            '<rect width="160" height="90" fill="url(#g)"/>' +
            '<circle cx="80" cy="45" r="22" fill="rgba(139,92,246,0.25)" stroke="#a78bfa" stroke-width="2"/>' +
            '<text x="80" y="52" text-anchor="middle" fill="#f5f3ff" font-family="sans-serif" font-size="22">♫</text>' +
            '</svg>'
        );

    // App State (Starts with the 4 default playlist tracks for everyone)
    const STATE = {
        items: DEFAULT_SONGS.map(s => ({ ...s })), // Default YouTube playlist
        videoQueue: [],         // Active playback queue for Video & Audio Mode
        audioQueue: [],         // Active playback queue for Pure Audio Mode
        get queue() {
            return this.experienceMode === 'audio' ? this.audioQueue : this.videoQueue;
        },
        set queue(val) {
            if (this.experienceMode === 'audio') {
                this.audioQueue = Array.isArray(val) ? val : [];
            } else {
                this.videoQueue = Array.isArray(val) ? val : [];
            }
        },
        favorites: [],          // Array of video IDs
        history: [],            // Watched history
        curatedLibraries: DEFAULT_CURATED_LIBRARIES.map(l => ({ ...l, videos: l.videos.map(v => ({ ...v })) })),
        customPlaylists: [],    // User-created playlists [{ id, name, videos, custom: true }]
        activeLibraryId: 'all-songs',
        activeVideoId: DEFAULT_SONGS[0].videoId,
        activeTrack: { ...DEFAULT_SONGS[0] },
        mode: localStorage.getItem(MODE_KEY) || 'adfree', // 'adfree' | 'official'
        searchTerm: '',
        activeTab: 'library',   // 'library' | 'queue' | 'saved' | 'favorites' | 'history'
        bgPlay: false,
        bgAudio: null,
        isFullscreen: false,
        pickerTrack: null,
        experienceMode: localStorage.getItem('sonora-experience-mode') || 'video', // 'video' | 'audio'
        activeVideoLibraryId: 'all-songs',
        activeAudioLibraryId: 'audio-trending-now',
        activeAudioCategory: 'all',
        isCollectionGridExpanded: false,
        isPlaying: false,
        repeatOne: false,
        volume: 100,
        isMuted: false,
        isSeeking: false,
        lastDuration: 0,
        lastPosition: 0,
        pendingResumeSec: 0
    };

    const PROGRESS_KEY = 'sonora_playback_progress_v1';
    let lastProgressSaveTs = 0;

    function readProgressMap() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
        } catch {
            return {};
        }
    }

    function getSavedVideoProgress(videoId) {
        if (!videoId) return { pos: 0, dur: 0 };
        const map = readProgressMap();
        const entry = map[videoId];
        if (entry && typeof entry === 'object') {
            const pos = Math.max(0, Math.floor(Number(entry.pos) || 0));
            const dur = Math.max(0, Math.floor(Number(entry.dur) || 0));
            if (dur > 15 && pos >= dur - 5) return { pos: 0, dur };
            return { pos: pos >= 2 ? pos : 0, dur };
        }
        const hist = (STATE.history || []).find(h => h && h.videoId === videoId);
        if (hist && Number(hist.resumeAt) >= 2) {
            const pos = Math.floor(Number(hist.resumeAt) || 0);
            const dur = Math.floor(Number(hist.durationSec) || 0);
            if (dur > 15 && pos >= dur - 5) return { pos: 0, dur };
            return { pos, dur };
        }
        return { pos: 0, dur: 0 };
    }

    function saveVideoProgress(videoId, posSec, durSec = 0, forceImmediate = false) {
        if (!videoId) return;
        const now = Date.now();
        if (!forceImmediate && (now - lastProgressSaveTs) < 2500) return;

        let cleanPos = Math.max(0, Math.floor(Number(posSec) || 0));
        const cleanDur = Math.max(0, Math.floor(Number(durSec) || 0));
        if (cleanDur > 15 && cleanPos >= cleanDur - 5) {
            cleanPos = 0;
        }

        // Sync onto matching STATE.history entry
        if (Array.isArray(STATE.history)) {
            const h = STATE.history.find(item => item && item.videoId === videoId);
            if (h) {
                h.resumeAt = cleanPos;
                if (cleanDur > 0) h.durationSec = cleanDur;
            }
        }

        try {
            const map = readProgressMap();
            if (cleanPos >= 2) {
                map[videoId] = { pos: cleanPos, dur: cleanDur, updatedAt: now };
            } else {
                delete map[videoId];
            }
            const keys = Object.keys(map);
            if (keys.length > 60) {
                keys
                    .sort((a, b) => (map[b].updatedAt || 0) - (map[a].updatedAt || 0))
                    .slice(60)
                    .forEach(k => delete map[k]);
            }
            localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
            if (forceImmediate) {
                localStorage.setItem(HISTORY_KEY, JSON.stringify(STATE.history));
            }
            lastProgressSaveTs = now;
        } catch {}
    }

    // DOM Elements Cache
    const DOM = {
        viewport: document.getElementById('sonora-viewport'),
        playerPane: document.querySelector('.player-pane'),
        expModeVideoBtn: document.getElementById('exp-mode-video'),
        expModeAudioBtn: document.getElementById('exp-mode-audio'),
        libraryTabLabel: document.getElementById('library-tab-label'),
        libraryPanelTitle: document.getElementById('library-panel-title'),
        queuePanelTitle: document.getElementById('queue-panel-title'),
        audioCatFilterBar: document.getElementById('audio-collection-filter-bar'),
        audioDeck: document.getElementById('audio-only-deck'),
        audioDeckBackdrop: document.getElementById('audio-deck-backdrop'),
        audioStatusText: document.getElementById('audio-deck-status-text'),
        audioShareBtn: document.getElementById('audio-share-btn'),
        audioFavBtn: document.getElementById('audio-fav-btn'),
        audioArtworkWrap: document.getElementById('audio-artwork-wrapper'),
        audioArtworkImg: document.getElementById('audio-artwork-img'),
        audioArtworkBadge: document.getElementById('audio-artwork-play-badge'),
        audioTrackTitle: document.getElementById('audio-track-title'),
        audioTrackSub: document.getElementById('audio-track-subtitle'),
        audioSeekSlider: document.getElementById('audio-seek-slider'),
        audioTimeCurrent: document.getElementById('audio-time-current'),
        audioTimeTotal: document.getElementById('audio-time-total'),
        audioShuffleBtn: document.getElementById('audio-shuffle-btn'),
        audioPrevBtn: document.getElementById('audio-prev-btn'),
        audioPlayPauseBtn: document.getElementById('audio-play-pause-btn'),
        audioPlayPauseIcon: document.getElementById('audio-play-pause-icon'),
        audioNextBtn: document.getElementById('audio-next-btn'),
        audioRepeatBtn: document.getElementById('audio-repeat-btn'),
        audioMuteBtn: document.getElementById('audio-mute-btn'),
        audioVolDownBtn: document.getElementById('audio-vol-down-btn'),
        audioVolUpBtn: document.getElementById('audio-vol-up-btn'),
        audioVolSlider: document.getElementById('audio-volume-slider'),
        audioVolLabel: document.getElementById('audio-vol-label'),
        addForm: document.getElementById('add-link-form'),
        addInput: document.getElementById('add-link-input'),
        playerContainer: document.getElementById('player-container'),
        playerStage: document.getElementById('player-stage'),
        fsNowPlaying: document.getElementById('fs-now-playing'),
        fsNextBtn: document.getElementById('fs-next-btn'),
        fsReloadBtn: document.getElementById('fs-reload-btn'),
        fsExitBtn: document.getElementById('fs-exit-btn'),
        nowPlayingTitle: document.getElementById('now-playing-title'),
        nowPlayingSub: document.getElementById('now-playing-sub'),
        modeBtn: document.getElementById('mode-btn'),
        modeBtnLabel: document.getElementById('mode-btn-label'),
        skipBtn: document.getElementById('skip-btn'),
        reloadBtn: document.getElementById('reload-btn'),
        minVideoBtn: document.getElementById('min-video-btn'),
        shareTrackBtn: document.getElementById('share-track-btn'),
        fullscreenBtn: document.getElementById('fullscreen-btn'),
        bgPlayBtn: document.getElementById('bg-play-btn'),
        searchForm: document.getElementById('header-search-form'),
        searchInput: document.getElementById('header-search-input'),
        searchClear: document.getElementById('header-search-clear'),
        searchBtn: document.getElementById('header-search-btn'),
        tabs: document.querySelectorAll('.tab-pill'),
        tabPanels: document.querySelectorAll('.tab-panel'),
        // Lists
        libraryList: document.getElementById('library-list'),
        libraryTabs: document.getElementById('library-tabs'),
        librarySelectorWrap: document.getElementById('library-selector-wrap'),
        toggleChipsGridBtn: document.getElementById('toggle-chips-grid-btn'),
        gridToggleIcon: document.getElementById('grid-toggle-icon'),
        gridToggleText: document.getElementById('grid-toggle-text'),
        suggestedCard: document.getElementById('suggested-card'),
        suggestedList: document.getElementById('suggested-track-list'),
        suggestedBadge: document.getElementById('suggested-badge'),
        toggleAddSongBtn: document.getElementById('toggle-add-song-btn'),
        libraryAddSongForm: document.getElementById('library-add-song-form'),
        libraryAddSongInput: document.getElementById('library-add-song-input'),
        libraryAddSongBtn: document.getElementById('library-add-song-btn'),
        cancelAddSongBtn: document.getElementById('cancel-add-song-btn'),
        queueList: document.getElementById('queue-list'),
        savedList: document.getElementById('saved-list'),
        favoritesList: document.getElementById('favorites-list'),
        historyList: document.getElementById('history-list'),
        // Counts
        libraryCount: document.getElementById('library-count'),
        queueCount: document.getElementById('queue-count'),
        savedCount: document.getElementById('saved-count'),
        favoritesCount: document.getElementById('favorites-count'),
        historyCount: document.getElementById('history-count'),
        // Panel actions
        newPlaylistBtn: document.getElementById('new-playlist-btn'),
        newPlaylistForm: document.getElementById('new-playlist-form'),
        newPlaylistInput: document.getElementById('new-playlist-input'),
        cancelPlaylistBtn: document.getElementById('cancel-playlist-btn'),
        playAllLibraryBtn: document.getElementById('play-all-library-btn'),
        queueAllLibraryBtn: document.getElementById('queue-all-library-btn'),
        clearQueueBtn: document.getElementById('clear-queue-btn'),
        shuffleQueueBtn: document.getElementById('shuffle-queue-btn'),
        exportSavedBtn: document.getElementById('export-saved-btn'),
        importSavedInput: document.getElementById('import-saved-input'),
        // Library Picker Modal
        pickerModal: document.getElementById('library-picker-modal'),
        pickerTitle: document.getElementById('library-picker-title'),
        pickerClose: document.getElementById('library-picker-close'),
        pickerList: document.getElementById('library-picker-list'),
        pickerNewForm: document.getElementById('library-picker-new-form'),
        pickerNewInput: document.getElementById('library-picker-new-input'),
        toast: document.getElementById('sonora-toast')
    };

    // -------------------------------------------------------------------------
    // 1. HELPERS & YOUTUBE URL PARSER
    // -------------------------------------------------------------------------
    function getAllSongsList() {
        const seen = new Set();
        const allSongs = [];

        // 1. Collect songs from all curated library folders
        (STATE.curatedLibraries || []).forEach(lib => {
            (lib.videos || []).forEach(v => {
                if (v && v.videoId && !seen.has(v.videoId)) {
                    seen.add(v.videoId);
                    allSongs.push({ ...v, _libName: lib.name });
                }
            });
        });

        // 2. Collect songs from all user custom library folders
        (STATE.customPlaylists || []).forEach(lib => {
            (lib.videos || []).forEach(v => {
                if (v && v.videoId && !seen.has(v.videoId)) {
                    seen.add(v.videoId);
                    allSongs.push({ ...v, _libName: lib.name });
                }
            });
        });

        // 3. Collect any additional user-saved songs
        (STATE.items || []).forEach(v => {
            if (v && v.videoId && !seen.has(v.videoId)) {
                seen.add(v.videoId);
                allSongs.push(v);
            }
        });

        return allSongs;
    }

    function getAllAudioTracksList() {
        const seen = new Set();
        const allAudio = [];
        AUDIO_CURATED_COLLECTIONS.forEach(col => {
            (col.videos || []).forEach(v => {
                if (v && v.videoId && !seen.has(v.videoId)) {
                    seen.add(v.videoId);
                    allAudio.push({ ...v, _libName: col.name });
                }
            });
        });
        (STATE.customPlaylists || []).forEach(lib => {
            (lib.videos || []).forEach(v => {
                if (v && v.videoId && !seen.has(v.videoId)) {
                    seen.add(v.videoId);
                    allAudio.push({ ...v, _libName: lib.name });
                }
            });
        });
        (STATE.items || []).forEach(v => {
            if (v && v.videoId && !seen.has(v.videoId)) {
                seen.add(v.videoId);
                allAudio.push(v);
            }
        });
        return allAudio;
    }

    function getAllLibraries() {
        if (STATE.experienceMode === 'audio') {
            const cat = STATE.activeAudioCategory || 'all';
            const filteredAudioCols = cat === 'all'
                ? AUDIO_CURATED_COLLECTIONS
                : AUDIO_CURATED_COLLECTIONS.filter(c => c.group === cat);

            if (cat === 'all') {
                const allAudioLib = {
                    id: 'audio-all-tracks',
                    name: '🎧 All Audio Tracks',
                    isAllSongs: true,
                    videos: getAllAudioTracksList()
                };
                return [...filteredAudioCols, ...STATE.customPlaylists, allAudioLib];
            }
            return [...filteredAudioCols, ...STATE.customPlaylists];
        }

        const allSongs = getAllSongsList();
        const allSongsLib = {
            id: 'all-songs',
            name: 'All Songs',
            isAllSongs: true,
            videos: allSongs
        };
        return [allSongsLib, ...STATE.customPlaylists, ...STATE.curatedLibraries];
    }

    function getActiveLibrary() {
        const all = getAllLibraries();
        const found = all.find(l => l.id === STATE.activeLibraryId);
        if (found) return found;
        if (all[0]) {
            STATE.activeLibraryId = all[0].id;
        }
        return all[0];
    }

    function getVideoId(input) {
        if (!input) return '';
        const raw = String(input).trim();

        // Extract URL if user pasted share text like "Check this out https://youtu.be/abc..."
        const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
        const candidate = urlMatch ? urlMatch[0] : (
            /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|yout-ube\.com)\//i.test(raw)
                ? 'https://' + raw
                : raw
        );

        try {
            const parsed = new URL(candidate);
            const host = parsed.hostname.toLowerCase().replace(/^(?:www|m|music)\./, '');
            let id = '';

            if (host === 'youtu.be') {
                id = parsed.pathname.split('/').filter(Boolean)[0] || '';
            } else if (
                host === 'youtube.com' ||
                host.endsWith('.youtube.com') ||
                host === 'yout-ube.com' ||
                host.endsWith('.yout-ube.com') ||
                host === 'youtube-nocookie.com'
            ) {
                id = parsed.searchParams.get('v') ||
                     parsed.pathname.match(/^\/(?:shorts|embed|live|v|watch)\/([^/?&#]+)/)?.[1] || '';
            }
            if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
        } catch {
            // Fall through to regex extraction
        }

        const regexMatch = raw.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/|\/v\/)([a-zA-Z0-9_-]{11})/);
        if (regexMatch && regexMatch[1]) return regexMatch[1];

        return /^[a-zA-Z0-9_-]{11}$/.test(raw) ? raw : '';
    }

    function extractAllVideoIds(input) {
        if (!input) return [];
        const raw = String(input).trim();
        const tokens = raw.split(/[\s,;]+/).filter(Boolean);
        const ids = [];
        const seen = new Set();
        tokens.forEach(token => {
            const cleaned = token.replace(/[),.;!?\]}]+$/, '');
            const vid = getVideoId(cleaned);
            if (vid && !seen.has(vid)) {
                seen.add(vid);
                ids.push(vid);
            }
        });
        if (!ids.length) {
            const single = getVideoId(raw);
            if (single) ids.push(single);
        }
        return ids;
    }

    function getPrimaryThumbnail(track) {
        if (track && track.thumbnail && /^https?:\/\//i.test(track.thumbnail)) {
            return track.thumbnail;
        }
        const vid = encodeURIComponent(track.videoId);
        return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    }

    function attachThumbnailFallback(imgEl, videoId) {
        if (!imgEl || !videoId) return;
        const vid = encodeURIComponent(videoId);
        const fallbacks = [
            `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
            `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
            `https://img.youtube.com/vi/${vid}/mqdefault.jpg`,
            `https://img.youtube.com/vi/${vid}/0.jpg`,
            `https://i.ytimg.com/vi/${vid}/default.jpg`,
            FALLBACK_THUMB_SVG
        ];
        let step = 0;
        imgEl.addEventListener('error', () => {
            if (step < fallbacks.length) {
                const nextSrc = fallbacks[step++];
                if (nextSrc === FALLBACK_THUMB_SVG) {
                    fetchVideoMeta(videoId).then(meta => {
                        if (!meta) {
                            purgeUnavailableVideo(videoId);
                        }
                    });
                }
                imgEl.src = nextSrc;
            }
        });
    }

    function getPlayerSrc(mode, videoId, startAt = 0) {
        if (!videoId) return '';
        const startParam = startAt > 0 ? `&start=${Math.floor(startAt)}` : '';

        if (mode === 'official') {
            return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&fs=1&enablejsapi=1${startParam}`;
        }
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&iv_load_policy=3&fs=1&enablejsapi=1${startParam}`;
    }

    function getShortsPlayerSrc(mode, videoId) {
        if (!videoId) return '';
        const originParam = (window.location && window.location.origin && /^https?:/i.test(window.location.origin))
            ? `&origin=${encodeURIComponent(window.location.origin)}`
            : '';
        if (mode === 'official') {
            return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&controls=0&disablekb=1&fs=0&rel=0&playsinline=1&iv_load_policy=3&modestbranding=1&enablejsapi=1${originParam}`;
        }
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&controls=0&disablekb=1&fs=0&rel=0&playsinline=1&iv_load_policy=3&modestbranding=1&enablejsapi=1${originParam}`;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Unified YouTube-style SVG Icons used across the ENTIRE Sonora App
    const YT_ICONS = {
        like: (filled = false) => `<svg class="yt-icon-svg" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
        watchLater: (filled = false) => `<svg class="yt-icon-svg" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14" stroke="${filled ? '#0f0f14' : 'currentColor'}"/></svg>`,
        queue: () => `<svg class="yt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
        share: () => `<svg class="yt-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>`
    };

    function showToast(msg, options = null) {
        if (!DOM.toast) return;
        clearTimeout(DOM.toast._timer);
        DOM.toast.innerHTML = '';
        const textSpan = document.createElement('span');
        textSpan.textContent = msg;
        DOM.toast.appendChild(textSpan);
        const hasAction = Boolean(options && options.actionLabel && typeof options.onAction === 'function');
        DOM.toast.classList.toggle('has-action', hasAction);
        if (hasAction) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sonora-toast-action';
            btn.textContent = options.actionLabel;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                DOM.toast.classList.remove('show', 'has-action');
                clearTimeout(DOM.toast._timer);
                options.onAction();
            });
            DOM.toast.appendChild(btn);
        }
        DOM.toast.classList.add('show');
        const duration = (options && options.duration) ? options.duration : (hasAction ? 5500 : 3200);
        DOM.toast._timer = setTimeout(() => {
            DOM.toast.classList.remove('show', 'has-action');
        }, duration);
    }

    function clearPlayerUnavailableOverlay() {
        const existing = document.getElementById('player-unavailable-overlay');
        if (existing) existing.remove();
    }

    function showPlayerUnavailableOverlay(titleText = 'This video is unavailable', subText = 'Try another video') {
        clearPlayerUnavailableOverlay();
        const host = DOM.playerContainer || DOM.playerStage;
        if (!host) return;
        const ov = document.createElement('div');
        ov.id = 'player-unavailable-overlay';
        ov.className = 'player-unavailable-overlay';
        ov.setAttribute('role', 'alert');
        ov.innerHTML = `
            <span class="player-unavail-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="player-unavail-title">${escapeHtml(titleText)}</div>
            <div class="player-unavail-sub">${escapeHtml(subText)}</div>
        `;
        host.appendChild(ov);
        if (typeof window._wakeSonoraFsControls === 'function') {
            window._wakeSonoraFsControls(true);
        }
    }

    let cachedSilentAudioUrl = null;
    function getSilentWavUrl() {
        if (cachedSilentAudioUrl) return cachedSilentAudioUrl;
        const sampleRate = 8000;
        const numSamples = sampleRate * 120; // 2 minutes continuous silent bridge to prevent rapid loop flickering
        const buffer = new ArrayBuffer(44 + numSamples * 2);
        const view = new DataView(buffer);
        const writeStr = (offset, str) => {
            for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
        };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + numSamples * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, numSamples * 2, true);
        cachedSilentAudioUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
        return cachedSilentAudioUrl;
    }

    async function fetchVideoMeta(videoId) {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        const endpoints = [
            `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
            `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`
        ];
        for (const url of endpoints) {
            try {
                const res = await fetch(url);
                if (!res.ok) continue;
                const data = await res.json();
                if (data && data.title) {
                    return {
                        title: String(data.title).trim(),
                        thumbnail: data.thumbnail_url ? String(data.thumbnail_url).trim() : `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
                    };
                }
            } catch {
                // Try next oEmbed endpoint
            }
        }
        return null;
    }

    function hydratePlaceholderTitles() {
        const needsHydration = (item) => {
            if (!item || !item.videoId) return false;
            const title = String(item.title || '').trim();
            if (!title || /^YouTube [Vv]ideo\s*·|^Video\s*\(/i.test(title)) return true;
            if (item.category && title === item.category) return true;
            return false;
        };
        const idsToFetch = new Set();
        const collect = (arr) => {
            (arr || []).forEach(item => {
                if (needsHydration(item)) {
                    idsToFetch.add(item.videoId);
                }
            });
        };
        collect(STATE.items);
        collect(STATE.videoQueue);
        collect(STATE.audioQueue);
        collect(STATE.history);
        STATE.customPlaylists.forEach(p => collect(p.videos));
        STATE.curatedLibraries.forEach(p => collect(p.videos));
        idsToFetch.forEach(videoId => {
            fetchVideoMeta(videoId).then(meta => {
                if (meta) updateTrackMetaEverywhere(videoId, meta);
            });
        });
    }

    function purgeUnavailableVideo(videoId, toastMessage) {
        if (!videoId) return;
        const filterOut = (arr) => Array.isArray(arr) ? arr.filter(v => v && v.videoId !== videoId) : [];
        STATE.items = filterOut(STATE.items);
        STATE.videoQueue = filterOut(STATE.videoQueue);
        STATE.audioQueue = filterOut(STATE.audioQueue);
        STATE.history = filterOut(STATE.history);
        STATE.favorites = (STATE.favorites || []).filter(fid => fid !== videoId);
        STATE.customPlaylists.forEach(p => { p.videos = filterOut(p.videos); });
        STATE.curatedLibraries.forEach(p => { p.videos = filterOut(p.videos); });
        AUDIO_CURATED_COLLECTIONS.forEach(c => { c.videos = filterOut(c.videos); });
        saveState();
        renderAll();
        if (toastMessage) showToast(toastMessage);
    }

    // -------------------------------------------------------------------------
    // 2. PERSISTENCE (IndexedDB + LocalStorage) & INITIALIZATION
    // -------------------------------------------------------------------------
    const IDB_NAME = 'sonora-music-db';
    const IDB_STORE = 'state';
    const IDB_KEY = 'sonora-app-state';

    function openSonoraDB() {
        return new Promise((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = (e) => reject(e.target.error);
        });
    }

    function saveToIndexedDB() {
        openSonoraDB().then(db => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            store.put({
                items: STATE.items,
                queue: STATE.videoQueue,
                videoQueue: STATE.videoQueue,
                audioQueue: STATE.audioQueue,
                favorites: STATE.favorites,
                history: STATE.history,
                customPlaylists: STATE.customPlaylists,
                activeVideoId: STATE.activeVideoId,
                activeLibraryId: STATE.activeLibraryId,
                mode: STATE.mode,
                updatedAt: Date.now()
            }, IDB_KEY);
        }).catch(() => {});
    }

    function loadFromIndexedDB() {
        return openSonoraDB().then(db => {
            return new Promise((resolve) => {
                const tx = db.transaction(IDB_STORE, 'readonly');
                const store = tx.objectStore(IDB_STORE);
                const getReq = store.get(IDB_KEY);
                getReq.onsuccess = () => resolve(getReq.result || null);
                getReq.onerror = () => resolve(null);
            });
        }).catch(() => null);
    }

    function ensureDefaultPlaylist() {
        const seeded = localStorage.getItem(DEFAULT_SEED_KEY);
        if (!seeded || !Array.isArray(STATE.items) || STATE.items.length === 0) {
            const existingById = new Map((STATE.items || []).map(i => [i.videoId, i]));
            const merged = [];
            DEFAULT_SONGS.forEach(def => {
                const existing = existingById.get(def.videoId);
                if (existing) {
                    existing.category = existing.category || def.category;
                    if (!existing.title || /^YouTube [Vv]ideo/i.test(existing.title)) {
                        existing.title = def.title;
                    }
                    merged.push(existing);
                    existingById.delete(def.videoId);
                } else {
                    merged.push({ ...def });
                }
            });
            existingById.forEach(val => merged.push(val));
            STATE.items = merged;
            try {
                localStorage.setItem(DEFAULT_SEED_KEY, '1');
            } catch {}
            saveState();
        }
        if (!STATE.activeVideoId && STATE.items.length > 0) {
            STATE.activeVideoId = STATE.items[0].videoId;
            STATE.activeTrack = STATE.items[0];
        }
    }

    function loadStorage() {
        try {
            // One-time clean reset so any old pre-loaded / test songs are cleared
            if (!localStorage.getItem(CLEAN_INIT_KEY)) {
                localStorage.removeItem(STORAGE_KEY);
                localStorage.removeItem(ACTIVE_KEY);
                localStorage.removeItem(QUEUE_KEY);
                localStorage.removeItem(AUDIO_QUEUE_KEY);
                localStorage.removeItem(FAVORITES_KEY);
                localStorage.removeItem(HISTORY_KEY);
                localStorage.removeItem(PLAYLISTS_KEY);
                localStorage.setItem(CLEAN_INIT_KEY, '1');
            }
            STATE.items = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            STATE.videoQueue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
            STATE.audioQueue = JSON.parse(localStorage.getItem(AUDIO_QUEUE_KEY) || '[]');
            STATE.favorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
            STATE.history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
            STATE.customPlaylists = JSON.parse(localStorage.getItem(PLAYLISTS_KEY) || '[]');
            STATE.activeVideoId = localStorage.getItem(ACTIVE_KEY) || '';
        } catch (e) {
            console.warn('[Sonora] Failed to read storage:', e);
        }
        ensureDefaultPlaylist();
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE.items));
            localStorage.setItem(QUEUE_KEY, JSON.stringify(STATE.videoQueue));
            localStorage.setItem(AUDIO_QUEUE_KEY, JSON.stringify(STATE.audioQueue));
            localStorage.setItem(FAVORITES_KEY, JSON.stringify(STATE.favorites));
            localStorage.setItem(HISTORY_KEY, JSON.stringify(STATE.history));
            localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(STATE.customPlaylists));
            localStorage.setItem(MODE_KEY, STATE.mode);
            if (STATE.activeVideoId) {
                localStorage.setItem(ACTIVE_KEY, STATE.activeVideoId);
            } else {
                localStorage.removeItem(ACTIVE_KEY);
            }
        } catch (e) {
            console.warn('[Sonora] Failed to save storage:', e);
        }
        saveToIndexedDB();
    }

    async function loadLibraries() {
        try {
            const res = await fetch('sonora-frontend/libraries.json?v=11');
            if (res.ok) {
                const parsed = await res.json();
                STATE.curatedLibraries = Array.isArray(parsed) && parsed.length
                    ? parsed
                    : DEFAULT_CURATED_LIBRARIES.map(l => ({ ...l, videos: l.videos.map(v => ({ ...v })) }));
            }
        } catch (err) {
            STATE.curatedLibraries = DEFAULT_CURATED_LIBRARIES.map(l => ({ ...l, videos: l.videos.map(v => ({ ...v })) }));
        }
        hydratePlaceholderTitles();
        renderAll();
    }

    function syncModeButtonUI() {
        if (!DOM.modeBtn || !DOM.modeBtnLabel) return;
        const isAdFree = STATE.mode !== 'official';
        DOM.modeBtn.classList.toggle('active', isAdFree);
        DOM.modeBtnLabel.textContent = isAdFree ? 'Ad-Free' : 'Embed';
    }

    function syncPlayerIdleState() {
        if (!DOM.playerPane) return;
        const isIdle = !STATE.activeVideoId;
        DOM.playerPane.classList.toggle('is-idle', isIdle);
    }

    // -------------------------------------------------------------------------
    // 3. PLAYBACK & PLAYLIST ENGINE
    // -------------------------------------------------------------------------
    function sendIframeCommand(func, args = []) {
        const iframe = document.getElementById('sonora-active-iframe');
        if (!iframe || !iframe.contentWindow) return;
        try {
            iframe.contentWindow.postMessage(JSON.stringify({
                event: 'command',
                func,
                args
            }), '*');
        } catch {}
    }

    function destroyActivePlayerIframe() {
        const existingFrames = document.querySelectorAll('#sonora-active-iframe, #player-stage iframe');
        existingFrames.forEach(f => {
            try {
                if (f.contentWindow) {
                    f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'stopVideo', args: [] }), '*');
                }
                f.src = 'about:blank';
                f.remove();
            } catch (e) {}
        });
        if (DOM.playerContainer) {
            DOM.playerContainer.classList.remove('has-video', 'is-controls-visible', 'is-paused');
        }
    }

    function claimSonoraSession(reason = 'play') {
        const payload = {
            type: 'SONORA_SESSION_CLAIM',
            instanceId: SONORA_INSTANCE_ID,
            reason,
            timestamp: Date.now()
        };
        try {
            if (sessionChannel) sessionChannel.postMessage(payload);
        } catch (e) {}
        try {
            localStorage.setItem(SESSION_CLAIM_KEY, JSON.stringify(payload));
        } catch (e) {}
    }

    function suspendLocalPlayerFromOtherSession() {
        const overlay = document.getElementById('sonora-hub-overlay');
        const hubFrame = document.getElementById('sonora-hub-frame');
        if (overlay) overlay.setAttribute('hidden', '');
        if (hubFrame && hubFrame.src && hubFrame.src !== 'about:blank') {
            try { hubFrame.src = 'about:blank'; } catch (e) {}
        }

        const activeIframe = document.getElementById('sonora-active-iframe');
        if (!activeIframe) return;

        destroyActivePlayerIframe();
        STATE.isPlaying = false;
        if (typeof syncAudioDeckUI === 'function') syncAudioDeckUI();

        if (STATE.bgAudio) {
            try { STATE.bgAudio.pause(); } catch (e) {}
        }
        if ('mediaSession' in navigator) {
            try { navigator.mediaSession.playbackState = 'paused'; } catch (e) {}
        }

        const stage = DOM.playerStage || DOM.playerContainer;
        if (stage && STATE.activeTrack) {
            const track = STATE.activeTrack;
            stage.innerHTML = `
                <button type="button" class="resume-poster" aria-label="Resume last track">
                    <img class="resume-thumb" src="${escapeHtml(getPrimaryThumbnail(track))}" alt="" referrerpolicy="no-referrer">
                    <span class="resume-overlay">▶ <strong>Tap to resume</strong><small>${escapeHtml(track.title)}</small></span>
                </button>`;
            const resumeImg = stage.querySelector('.resume-thumb');
            attachThumbnailFallback(resumeImg, track.videoId);
            stage.querySelector('.resume-poster').addEventListener('click', () => playTrack(track));
            if (DOM.nowPlayingSub) {
                DOM.nowPlayingSub.textContent = 'Paused · tap the player to resume';
            }
        }
    }

    if (sessionChannel) {
        sessionChannel.addEventListener('message', (e) => {
            const data = e && e.data;
            if (data && data.type === 'SONORA_SESSION_CLAIM' && data.instanceId && data.instanceId !== SONORA_INSTANCE_ID) {
                suspendLocalPlayerFromOtherSession();
            }
        });
    }

    window.addEventListener('storage', (e) => {
        if (e.key === SESSION_CLAIM_KEY && e.newValue) {
            try {
                const data = JSON.parse(e.newValue);
                if (data && data.instanceId && data.instanceId !== SONORA_INSTANCE_ID) {
                    suspendLocalPlayerFromOtherSession();
                }
            } catch (err) {}
        }
    });

    function playTrack(track) {
        if (!track || !track.videoId) return;

        // Save outgoing video's exact playback position before switching
        if (STATE.activeVideoId && STATE.activeVideoId !== track.videoId && STATE.lastPosition >= 2) {
            saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
        }

        // Compute resume start time when continuing a previously watched video
        let resumeStartSec = 0;
        if (track._resumeFromSaved || (typeof track.resumeAt === 'number' && track.resumeAt >= 2)) {
            const savedProg = getSavedVideoProgress(track.videoId);
            resumeStartSec = savedProg.pos >= 2
                ? savedProg.pos
                : Math.max(0, Math.floor(Number(track.resumeAt) || 0));
        }

        // Enforce single active player across all tabs/sessions and destroy any prior player on this page
        claimSonoraSession('play');
        destroyActivePlayerIframe();

        STATE.activeVideoId = track.videoId;
        STATE.activeTrack = track;
        // Remove track from queue once it has been played
        if (Array.isArray(STATE.queue) && STATE.queue.some(q => q && q.videoId === track.videoId)) {
            STATE.queue = STATE.queue.filter(q => q && q.videoId !== track.videoId);
        }
        if (DOM.playerPane) {
            DOM.playerPane.classList.remove('is-idle', 'is-video-minimized');
        }
        if (DOM.minVideoBtn) {
            DOM.minVideoBtn.classList.remove('active');
            DOM.minVideoBtn.innerHTML = '🗗 <span>Mini</span>';
        }
        saveState();

        // Add to history (preserving saved resume progress)
        const existingIdx = STATE.history.findIndex(h => h.videoId === track.videoId);
        const existingEntry = existingIdx > -1 ? STATE.history[existingIdx] : null;
        if (existingIdx > -1) STATE.history.splice(existingIdx, 1);
        const savedProgNow = getSavedVideoProgress(track.videoId);
        STATE.history.unshift({
            ...track,
            _resumeFromSaved: undefined,
            resumeAt: resumeStartSec || savedProgNow.pos || (existingEntry && existingEntry.resumeAt) || 0,
            durationSec: savedProgNow.dur || (existingEntry && existingEntry.durationSec) || track.durationSec || 0,
            playedAt: Date.now()
        });
        if (STATE.history.length > 50) STATE.history.pop();
        saveState();

        if (track && track.videoId) {
            try {
                if (DOM.playerPane && DOM.playerPane.classList.contains('is-video-minimized')) {
                    localStorage.setItem('sonora_mini_active', 'true');
                }
                localStorage.setItem('sonora_active_track', JSON.stringify(track));
                localStorage.setItem('sonora_active_video_id', track.videoId);
            } catch {}
        }

        // Render iframe into stage (sandboxed to prevent opening external tabs or leaving Sonora)
        clearPlayerUnavailableOverlay();
        const src = getPlayerSrc(STATE.mode, track.videoId, resumeStartSec);
        const stage = DOM.playerStage || DOM.playerContainer;
        stage.innerHTML = `
            <iframe
                id="sonora-active-iframe"
                src="${src}"
                title="${escapeHtml(track.title || 'Sonora Player')}"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowfullscreen
                webkitallowfullscreen
                mozallowfullscreen
                referrerpolicy="strict-origin-when-cross-origin">
            </iframe>
        `;

        STATE.isPlaying = true;
        STATE.lastPosition = resumeStartSec;
        STATE.pendingResumeSec = resumeStartSec;
        STATE.lastDuration = savedProgNow.dur || 0;
        if (resumeStartSec >= 2) {
            showToast(`Resuming from ${formatSeconds(resumeStartSec)} ▶`);
        }
        if (DOM.playerContainer) {
            DOM.playerContainer.classList.add('has-video');
            DOM.playerContainer.classList.remove('is-paused');
        }
        if (typeof window._wakeSonoraFsControls === 'function') {
            window._wakeSonoraFsControls();
        }
        if (STATE.isFullscreen && DOM.playerContainer) {
            setTimeout(() => {
                try { DOM.playerContainer.focus({ preventScroll: true }); } catch {}
            }, 60);
        }

        const mountedIframe = document.getElementById('sonora-active-iframe');
        if (mountedIframe) {
            const targetOrigin = STATE.mode === 'official' ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
            const registerTelemetry = () => {
                try {
                    if (mountedIframe.contentWindow) {
                        mountedIframe.contentWindow.postMessage(JSON.stringify({
                            event: 'listening',
                            id: 1,
                            channel: 'widget'
                        }), targetOrigin);
                        sendIframeCommand('addEventListener', ['onStateChange']);
                        sendIframeCommand('addEventListener', ['onError']);
                        sendIframeCommand('setPlaybackQuality', [STATE.experienceMode === 'audio' ? 'small' : 'hd720']);
                        if (STATE.isMuted) {
                            sendIframeCommand('mute');
                        } else if (typeof STATE.volume === 'number') {
                            sendIframeCommand('setVolume', [STATE.volume]);
                        }
                    }
                } catch (e) {}
            };
            mountedIframe.addEventListener('load', () => {
                registerTelemetry();
                setTimeout(registerTelemetry, 350);
                setTimeout(registerTelemetry, 1000);
            });
        }

        const displayTitle = track.title || `Video (${track.videoId})`;
        if (DOM.nowPlayingTitle) DOM.nowPlayingTitle.textContent = displayTitle;
        if (DOM.fsNowPlaying) DOM.fsNowPlaying.textContent = displayTitle;
        if (DOM.nowPlayingSub) {
            DOM.nowPlayingSub.textContent = 'Now Playing';
        }

        // Arm the continuous audio bridge so Android/iOS notification bar stays alive without rapid loop resets
        if (!STATE.bgAudio) {
            try {
                STATE.bgAudio = new Audio(getSilentWavUrl());
                STATE.bgAudio.loop = true;
                STATE.bgAudio.volume = 0.01;
            } catch {}
        }
        if (STATE.bgAudio) {
            STATE.bgAudio.play().catch(() => {});
        }

        // Set rich MediaSession metadata directly after audio activation
        updateMediaSession(track);
        syncAudioDeckUI();
        syncAudioSeekUI();

        renderAll();
    }

    function formatSeconds(sec) {
        if (!sec || !isFinite(sec) || sec < 0) return '0:00';
        const total = Math.floor(sec);
        const hrs = Math.floor(total / 3600);
        const mins = Math.floor((total % 3600) / 60);
        const secs = total % 60;
        if (hrs > 0) {
            return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${mins}:${String(secs).padStart(2, '0')}`;
    }

    function syncExperienceModeUI() {
        const isAudioOnly = STATE.experienceMode === 'audio';
        if (DOM.viewport) {
            DOM.viewport.classList.toggle('is-audio-theme', isAudioOnly);
        }
        if (DOM.playerPane) {
            DOM.playerPane.classList.toggle('is-audio-only-mode', isAudioOnly);
            if (isAudioOnly) {
                DOM.playerPane.classList.remove('is-video-minimized');
            }
        }
        if (DOM.expModeVideoBtn) {
            DOM.expModeVideoBtn.classList.toggle('active', !isAudioOnly);
            DOM.expModeVideoBtn.setAttribute('aria-selected', String(!isAudioOnly));
        }
        if (DOM.expModeAudioBtn) {
            DOM.expModeAudioBtn.classList.toggle('active', isAudioOnly);
            DOM.expModeAudioBtn.setAttribute('aria-selected', String(isAudioOnly));
        }
        if (DOM.audioCatFilterBar) {
            if (isAudioOnly) {
                DOM.audioCatFilterBar.removeAttribute('hidden');
            } else {
                DOM.audioCatFilterBar.setAttribute('hidden', '');
            }
        }
        if (DOM.libraryPanelTitle) {
            DOM.libraryPanelTitle.textContent = isAudioOnly ? '🎧 Music Collections' : 'Libraries';
        }
        if (DOM.libraryTabLabel) {
            DOM.libraryTabLabel.textContent = isAudioOnly ? 'Collections' : 'Library';
        }
        if (DOM.queuePanelTitle) {
            DOM.queuePanelTitle.textContent = isAudioOnly ? '🎧 Audio Queue (Up Next)' : '🎬 Video Queue (Up Next)';
        }
        syncAudioDeckUI();
        syncAudioSeekUI();
    }

    function setExperienceMode(mode) {
        const prevMode = STATE.experienceMode;
        const nextMode = (mode === 'audio') ? 'audio' : 'video';

        if (prevMode !== nextMode) {
            if (prevMode === 'video') {
                STATE.activeVideoLibraryId = STATE.activeLibraryId || 'all-songs';
            } else {
                STATE.activeAudioLibraryId = STATE.activeLibraryId || 'audio-trending-now';
            }
            STATE.experienceMode = nextMode;
            STATE.activeLibraryId = nextMode === 'audio'
                ? (STATE.activeAudioLibraryId || 'audio-trending-now')
                : (STATE.activeVideoLibraryId || 'all-songs');
        } else {
            STATE.experienceMode = nextMode;
        }

        try {
            localStorage.setItem('sonora-experience-mode', STATE.experienceMode);
        } catch (e) {}

        // Optimize background video quality in Pure Audio Mode ('small') to save data/battery while preserving high audio quality
        sendIframeCommand('setPlaybackQuality', [STATE.experienceMode === 'audio' ? 'small' : 'hd720']);

        syncExperienceModeUI();
        renderLibraryTabs();
        renderLibrary();
        renderQueue();
        renderSuggestions();

        showToast(STATE.experienceMode === 'audio'
            ? '🎧 Pure Audio Mode (Music Collections · Low-Data High-Audio Stream)'
            : '🎬 Video & Audio Mode active');
    }

    function syncAudioSeekUI() {
        if (STATE.isSeeking) return;
        const dur = STATE.lastDuration || 0;
        const pos = Math.min(STATE.lastPosition || 0, dur || 99999);
        if (DOM.audioTimeCurrent) {
            DOM.audioTimeCurrent.textContent = formatSeconds(pos);
        }
        if (DOM.audioTimeTotal) {
            DOM.audioTimeTotal.textContent = dur > 0 ? formatSeconds(dur) : (STATE.isPlaying ? 'LIVE' : '0:00');
        }
        if (DOM.audioSeekSlider) {
            if (dur > 0) {
                const ratio = Math.max(0, Math.min(1000, Math.round((pos / dur) * 1000)));
                DOM.audioSeekSlider.value = String(ratio);
            } else {
                DOM.audioSeekSlider.value = '0';
            }
        }
    }

    function syncAudioDeckUI() {
        if (!DOM.audioDeck) return;
        const track = STATE.activeTrack;
        const hasIframe = Boolean(document.getElementById('sonora-active-iframe'));
        const playing = hasIframe && STATE.isPlaying;

        DOM.audioDeck.classList.toggle('is-playing', playing);

        if (DOM.audioStatusText) {
            DOM.audioStatusText.textContent = playing
                ? 'STREAMING PURE AUDIO'
                : (hasIframe ? 'AUDIO PAUSED' : 'PURE AUDIO READY');
        }

        if (DOM.audioPlayPauseIcon) {
            DOM.audioPlayPauseIcon.textContent = playing ? '⏸' : '▶';
        }
        if (typeof window._syncYtmMiniPlayer === 'function') {
            window._syncYtmMiniPlayer();
        }
        if (DOM.audioArtworkBadge) {
            DOM.audioArtworkBadge.textContent = playing ? '⏸' : '▶';
        }

        if (track) {
            const thumb = getPrimaryThumbnail(track);
            if (DOM.audioArtworkImg && DOM.audioArtworkImg.dataset.vid !== track.videoId) {
                DOM.audioArtworkImg.dataset.vid = track.videoId;
                DOM.audioArtworkImg.src = thumb;
                attachThumbnailFallback(DOM.audioArtworkImg, track.videoId);
            }
            if (DOM.audioDeckBackdrop) {
                DOM.audioDeckBackdrop.style.backgroundImage = `url("${thumb}")`;
            }
            if (DOM.audioTrackTitle) {
                DOM.audioTrackTitle.textContent = track.title || `Track (${track.videoId})`;
            }
            if (DOM.audioTrackSub) {
                const activeLib = getActiveLibrary();
                const cat = track.category || (activeLib ? activeLib.name : 'Sonora Music');
                DOM.audioTrackSub.textContent = `${cat} · Ad-Free Audio Stream`;
            }
            if (DOM.audioFavBtn) {
                const isFav = STATE.favorites.includes(track.videoId) || STATE.favorites.some(f => f && f.videoId === track.videoId);
                DOM.audioFavBtn.textContent = isFav ? '❤️' : '🤍';
            }
        }

        if (DOM.audioRepeatBtn) {
            DOM.audioRepeatBtn.classList.toggle('active', Boolean(STATE.repeatOne));
        }
        if (DOM.audioMuteBtn) {
            DOM.audioMuteBtn.textContent = (STATE.isMuted || STATE.volume === 0) ? '🔇' : (STATE.volume < 50 ? '🔉' : '🔊');
        }
        if (DOM.audioVolSlider) {
            DOM.audioVolSlider.value = String(STATE.isMuted ? 0 : STATE.volume);
        }
        if (DOM.audioVolLabel) {
            DOM.audioVolLabel.textContent = `${STATE.isMuted ? 0 : STATE.volume}%`;
        }
    }

    function toggleAudioPlayPause() {
        const hasIframe = Boolean(document.getElementById('sonora-active-iframe'));
        if (!hasIframe) {
            if (STATE.activeTrack && STATE.activeTrack.videoId) {
                playTrack(STATE.activeTrack);
            } else {
                const activeLib = getActiveLibrary();
                const first = activeLib && activeLib.videos && activeLib.videos[0] ? activeLib.videos[0] : STATE.items[0];
                if (first) playTrack(first);
            }
            return;
        }

        if (STATE.isPlaying) {
            sendIframeCommand('pauseVideo');
            STATE.isPlaying = false;
            if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
            if (STATE.bgAudio) STATE.bgAudio.pause();
            if (DOM.nowPlayingSub) DOM.nowPlayingSub.textContent = 'Paused';
        } else {
            claimSonoraSession('play');
            sendIframeCommand('playVideo');
            STATE.isPlaying = true;
            if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
            if (STATE.bgAudio) STATE.bgAudio.play().catch(() => {});
            if (DOM.nowPlayingSub) DOM.nowPlayingSub.textContent = 'Now Playing';
        }
        syncAudioDeckUI();
    }

    function updateMediaSession(track) {
        if (!('mediaSession' in navigator) || !track) return;
        try {
            const vid = encodeURIComponent(track.videoId);
            const thumbUrl = getPrimaryThumbnail(track);
            const title = track.title || 'Sonora Music';
            navigator.mediaSession.metadata = new MediaMetadata({
                title: title,
                artist: 'Sonora - Arcade Hub',
                album: 'Sonora Playlist',
                artwork: [
                    { src: thumbUrl, sizes: '512x512', type: 'image/jpeg' },
                    { src: `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`, sizes: '1280x720', type: 'image/jpeg' },
                    { src: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' },
                    { src: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`, sizes: '320x180', type: 'image/jpeg' },
                    { src: `${window.location.origin}/favicon.png`, sizes: '192x192', type: 'image/png' }
                ]
            });
            navigator.mediaSession.playbackState = 'playing';

            navigator.mediaSession.setActionHandler('play', () => {
                claimSonoraSession('play');
                sendIframeCommand('playVideo');
                STATE.isPlaying = true;
                navigator.mediaSession.playbackState = 'playing';
                if (STATE.bgAudio) STATE.bgAudio.play().catch(() => {});
                syncAudioDeckUI();
            });

            navigator.mediaSession.setActionHandler('pause', () => {
                sendIframeCommand('pauseVideo');
                STATE.isPlaying = false;
                navigator.mediaSession.playbackState = 'paused';
                if (STATE.bgAudio) STATE.bgAudio.pause();
                syncAudioDeckUI();
            });

            navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
            navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious());
            navigator.mediaSession.setActionHandler('seekto', (details) => {
                if (details.seekTime != null) {
                    sendIframeCommand('seekTo', [details.seekTime, true]);
                    STATE.lastPosition = details.seekTime;
                    syncAudioSeekUI();
                    if ('setPositionState' in navigator.mediaSession && STATE.lastDuration) {
                        try {
                            navigator.mediaSession.setPositionState({
                                duration: STATE.lastDuration,
                                playbackRate: 1,
                                position: details.seekTime
                            });
                        } catch {}
                    }
                }
            });
            navigator.mediaSession.setActionHandler('seekforward', (details) => {
                const step = details.seekOffset || 10;
                const nextPos = Math.min(STATE.lastDuration || 9999, (STATE.lastPosition || 0) + step);
                sendIframeCommand('seekTo', [nextPos, true]);
                STATE.lastPosition = nextPos;
                syncAudioSeekUI();
                if ('setPositionState' in navigator.mediaSession && STATE.lastDuration) {
                    try {
                        navigator.mediaSession.setPositionState({
                            duration: STATE.lastDuration,
                            playbackRate: 1,
                            position: nextPos
                        });
                    } catch {}
                }
            });
            navigator.mediaSession.setActionHandler('seekbackward', (details) => {
                const step = details.seekOffset || 10;
                const prevPos = Math.max(0, (STATE.lastPosition || 0) - step);
                sendIframeCommand('seekTo', [prevPos, true]);
                STATE.lastPosition = prevPos;
                syncAudioSeekUI();
                if ('setPositionState' in navigator.mediaSession && STATE.lastDuration) {
                    try {
                        navigator.mediaSession.setPositionState({
                            duration: STATE.lastDuration,
                            playbackRate: 1,
                            position: prevPos
                        });
                    } catch {}
                }
            });
            navigator.mediaSession.setActionHandler('stop', () => {
                sendIframeCommand('stopVideo');
                STATE.isPlaying = false;
                navigator.mediaSession.playbackState = 'none';
                if (STATE.bgAudio) STATE.bgAudio.pause();
                syncAudioDeckUI();
            });
        } catch (err) {
            console.warn('[Sonora] MediaSession update failed:', err);
        }
    }

    function playPrevious() {
        if (STATE.history.length > 1) {
            // Remove current video from history head so repeated Prev clicks walk backwards cleanly
            if (STATE.history[0] && STATE.history[0].videoId === STATE.activeVideoId) {
                STATE.history.shift();
            }
            const prev = STATE.history[0];
            if (prev && prev.videoId) {
                saveState();
                playTrack(prev);
                if (typeof window._syncYouTubeMobileUI === 'function') window._syncYouTubeMobileUI();
                showToast(`Playing previous: ${prev.title || prev.videoId}`);
                return;
            }
        }
        const activeLib = getActiveLibrary();
        const videos = (activeLib && activeLib.videos && activeLib.videos.length) ? activeLib.videos : STATE.items;
        const currentIdx = videos.findIndex(v => v.videoId === STATE.activeVideoId);
        if (currentIdx > 0) {
            playTrack(videos[currentIdx - 1]);
            if (typeof window._syncYouTubeMobileUI === 'function') window._syncYouTubeMobileUI();
            showToast(`Playing previous: ${videos[currentIdx - 1].title || videos[currentIdx - 1].videoId}`);
        } else if (videos.length > 0) {
            playTrack(videos[videos.length - 1]);
            if (typeof window._syncYouTubeMobileUI === 'function') window._syncYouTubeMobileUI();
            showToast(`Playing: ${videos[videos.length - 1].title || videos[videos.length - 1].videoId}`);
        }
    }

    function playNext() {
        if (STATE.queue.length > 0) {
            const nextTrack = STATE.queue.shift();
            saveState();
            playTrack(nextTrack);
            if (typeof window._syncYouTubeMobileUI === 'function') window._syncYouTubeMobileUI();
            showToast(`Playing next from queue: ${nextTrack.title || nextTrack.videoId}`);
            return;
        }
        if (typeof window._sonoraPlayYtmNext === 'function' && window._sonoraPlayYtmNext()) {
            return;
        }
        const activeLib = getActiveLibrary();
        const videos = (activeLib && activeLib.videos && activeLib.videos.length) ? activeLib.videos : STATE.items;
        if (videos && videos.length > 0) {
            const currentIdx = videos.findIndex(v => v.videoId === STATE.activeVideoId);
            const nextIdx = (currentIdx >= 0 && currentIdx + 1 < videos.length) ? currentIdx + 1 : 0;
            playTrack(videos[nextIdx]);
            showToast(`Playing next: ${videos[nextIdx].title || videos[nextIdx].videoId}`);
        } else {
            showToast('Select or add a track to play!');
        }
    }

    function addToQueue(track) {
        if (!track || !track.videoId) return;
        const exists = STATE.queue.some(q => q.videoId === track.videoId);
        if (exists) {
            showToast('Already in your queue');
            return;
        }
        STATE.queue.push(track);
        saveState();
        renderQueue();
        if (typeof window._syncYouTubeMobileUI === 'function') window._syncYouTubeMobileUI();
        showToast('Added to queue 🎵');
    }

    function toggleFavorite(track) {
        if (!track || !track.videoId) return;
        const index = STATE.favorites.indexOf(track.videoId);
        if (index > -1) {
            STATE.favorites.splice(index, 1);
            showToast('Removed from favorites');
        } else {
            STATE.favorites.push(track.videoId);
            if (window.SonoraKeywordStore) window.SonoraKeywordStore.addInterestFromVideo(track, 'liked');
            showToast('Saved to favorites ❤️');
        }
        saveState();
        renderAll();
    }

    function deleteSaved(videoId) {
        STATE.items = STATE.items.filter(i => i.videoId !== videoId);
        saveState();
        renderAll();
        showToast('Removed song from library');
    }

    function createCustomPlaylist(name) {
        const cleanName = String(name || '').trim();
        if (!cleanName) {
            showToast('Please enter a library name');
            return null;
        }
        const duplicate = STATE.customPlaylists.find(p => p.name.toLowerCase() === cleanName.toLowerCase());
        if (duplicate) {
            STATE.activeLibraryId = duplicate.id;
            renderLibraryTabs();
            renderLibrary();
            showToast(`Switched to existing library "${duplicate.name}" 📁`);
            return duplicate;
        }
        const id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
        const newLib = {
            id,
            name: cleanName,
            custom: true,
            videos: [],
            createdAt: Date.now()
        };
        STATE.customPlaylists.push(newLib);
        STATE.activeLibraryId = id;
        saveState();
        renderLibraryTabs();
        renderLibrary();
        showToast(`Created library "${cleanName}" 📁`);
        return newLib;
    }

    function deleteCustomPlaylist(playlistId) {
        const target = STATE.customPlaylists.find(p => p.id === playlistId);
        if (!target) return;
        STATE.customPlaylists = STATE.customPlaylists.filter(p => p.id !== playlistId);
        if (STATE.activeLibraryId === playlistId) {
            STATE.activeLibraryId = STATE.customPlaylists[0]?.id || 'all-songs';
        }
        saveState();
        renderLibraryTabs();
        renderLibrary();
        showToast(`Deleted library "${target.name}"`);
    }

    function addTrackToCustomPlaylist(track, targetPlaylistId) {
        if (!track || !track.videoId) return;
        if (!targetPlaylistId) {
            openLibraryPickerModal(track);
            return;
        }
        let playlist = STATE.customPlaylists.find(p => p.id === targetPlaylistId);
        if (!playlist) return;

        if (playlist.videos.some(v => v.videoId === track.videoId)) {
            showToast(`Already in "${playlist.name}"`);
            return;
        }
        playlist.videos.unshift({
            id: track.id || `yt-${track.videoId}`,
            videoId: track.videoId,
            title: track.title || `YouTube Video · ${track.videoId}`,
            thumbnail: track.thumbnail || getPrimaryThumbnail(track),
            addedAt: Date.now()
        });
        if (window.SonoraKeywordStore) window.SonoraKeywordStore.addInterestFromVideo(track, 'saved');
        saveState();
        renderLibraryTabs();
        renderLibrary();
        showToast(`Added to "${playlist.name}" 📁`);
    }

    function openLibraryPickerModal(track) {
        if (!track || !track.videoId) return;
        STATE.pickerTrack = track;
        if (!DOM.pickerModal || !DOM.pickerList) {
            const fallbackLib = STATE.customPlaylists.find(p => p.id === STATE.activeLibraryId) ||
                                STATE.customPlaylists[0] ||
                                createCustomPlaylist('My Library');
            if (fallbackLib) addTrackToCustomPlaylist(track, fallbackLib.id);
            return;
        }

        if (DOM.pickerTitle) {
            DOM.pickerTitle.textContent = `Add "${track.title || track.videoId}" to Library`;
        }
        DOM.pickerList.innerHTML = '';

        if (!STATE.customPlaylists.length) {
            DOM.pickerList.innerHTML = `<div style="color: var(--sonora-muted); font-size: 0.78rem; padding: 6px 4px;">No custom libraries yet. Create your first library below!</div>`;
        } else {
            STATE.customPlaylists.forEach(lib => {
                const alreadyIn = (lib.videos || []).some(v => v.videoId === track.videoId);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'library-picker-option';
                btn.innerHTML = `
                    <span>📁 ${escapeHtml(lib.name)} <small style="color:var(--sonora-muted);">(${(lib.videos || []).length})</small></span>
                    <span style="color:${alreadyIn ? 'var(--sonora-cyan)' : 'var(--sonora-accent-light)'}; font-size:0.75rem;">
                        ${alreadyIn ? '✓ Added' : '➕ Add'}
                    </span>
                `;
                btn.addEventListener('click', () => {
                    addTrackToCustomPlaylist(track, lib.id);
                    DOM.pickerModal.setAttribute('hidden', '');
                });
                DOM.pickerList.appendChild(btn);
            });
        }

        if (DOM.pickerNewInput) DOM.pickerNewInput.value = '';
        DOM.pickerModal.removeAttribute('hidden');
        if (!STATE.customPlaylists.length && DOM.pickerNewInput) {
            DOM.pickerNewInput.focus();
        }
    }

    function addSongsToLibrary(rawInput, targetLibId, autoPlayFirst = false) {
        const videoIds = extractAllVideoIds(rawInput);
        if (!videoIds.length) {
            showToast('Please paste one or more valid YouTube links');
            return false;
        }

        const activeLib = targetLibId
            ? getAllLibraries().find(l => l.id === targetLibId)
            : getActiveLibrary();

        const addedTracks = [];
        videoIds.forEach((videoId, idx) => {
            const defaultThumb = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
            let existing = STATE.items.find(i => i.videoId === videoId);
            if (!existing) {
                existing = {
                    id: `yt-${videoId}`,
                    videoId,
                    title: `YouTube Video · ${videoId}`,
                    thumbnail: defaultThumb,
                    addedAt: Date.now() + idx
                };
                STATE.items.unshift(existing);
            } else if (!existing.thumbnail) {
                existing.thumbnail = defaultThumb;
            }

            if (activeLib && activeLib.custom) {
                if (!activeLib.videos.some(v => v.videoId === videoId)) {
                    activeLib.videos.unshift({
                        id: existing.id,
                        videoId: existing.videoId,
                        title: existing.title,
                        thumbnail: existing.thumbnail,
                        addedAt: Date.now() + idx
                    });
                }
            }
            addedTracks.push(existing);

            fetchVideoMeta(videoId).then(meta => {
                if (meta) {
                    updateTrackMetaEverywhere(videoId, meta);
                } else {
                    purgeUnavailableVideo(videoId, 'That YouTube link is unavailable or restricted and was removed');
                }
            });
        });

        saveState();
        renderAll();

        if (autoPlayFirst && addedTracks.length > 0) {
            playTrack(addedTracks[0]);
            if (addedTracks.length > 1) {
                const existingQueueIds = new Set(STATE.queue.map(q => q.videoId));
                addedTracks.slice(1).forEach(t => {
                    if (!existingQueueIds.has(t.videoId)) STATE.queue.push(t);
                });
                saveState();
                renderQueue();
            }
        } else if (!STATE.activeVideoId && addedTracks.length > 0) {
            playTrack(addedTracks[0]);
        }

        const libLabel = activeLib && activeLib.custom ? `"${activeLib.name}"` : 'Library';
        showToast(addedTracks.length === 1
            ? `Added song to ${libLabel} 🎶`
            : `Added ${addedTracks.length} songs to ${libLabel} 🎶`);
        return true;
    }

    function removeTrackFromPlaylist(playlistId, videoId) {
        const playlist = STATE.customPlaylists.find(p => p.id === playlistId);
        if (!playlist) return;
        playlist.videos = playlist.videos.filter(v => v.videoId !== videoId);
        saveState();
        renderLibraryTabs();
        renderLibrary();
        showToast(`Removed from "${playlist.name}"`);
    }

    function updateTrackMetaEverywhere(videoId, meta) {
        if (!videoId || !meta) return;
        const formatTitle = (item, rawTitle) => {
            if (!rawTitle) return item.title;
            if (item.category && !rawTitle.toLowerCase().startsWith(item.category.toLowerCase())) {
                return `${item.category} · ${rawTitle}`;
            }
            return rawTitle;
        };
        const applyMeta = (item) => {
            if (item.videoId !== videoId) return;
            if (meta.title) item.title = formatTitle(item, meta.title);
            if (meta.thumbnail) item.thumbnail = meta.thumbnail;
        };
        STATE.items.forEach(applyMeta);
        STATE.videoQueue.forEach(applyMeta);
        STATE.audioQueue.forEach(applyMeta);
        STATE.history.forEach(applyMeta);
        STATE.customPlaylists.forEach(p => (p.videos || []).forEach(applyMeta));
        STATE.curatedLibraries.forEach(p => (p.videos || []).forEach(applyMeta));
        AUDIO_CURATED_COLLECTIONS.forEach(c => (c.videos || []).forEach(applyMeta));
        if (STATE.activeTrack && STATE.activeTrack.videoId === videoId) {
            if (meta.title) {
                const nextTitle = formatTitle(STATE.activeTrack, meta.title);
                STATE.activeTrack.title = nextTitle;
                if (DOM.nowPlayingTitle) DOM.nowPlayingTitle.textContent = nextTitle;
                if (DOM.fsNowPlaying) DOM.fsNowPlaying.textContent = nextTitle;
            }
            if (meta.thumbnail) {
                STATE.activeTrack.thumbnail = meta.thumbnail;
            }
        }
        saveState();
        renderAll();
    }

    // -------------------------------------------------------------------------
    // 4. RENDERING PANELS
    // -------------------------------------------------------------------------
    function createTrackItem(track, options = {}) {
        const isPlaying = STATE.activeVideoId === track.videoId;
        const isFav = STATE.favorites.includes(track.videoId);

        const div = document.createElement('div');
        div.className = `track-item ${isPlaying ? 'playing' : ''}`;

        const thumbUrl = getPrimaryThumbnail(track);
        const safeTitle = escapeHtml(track.title || `YouTube Video · ${track.videoId}`);

        div.innerHTML = `
            <img class="track-thumb" src="${escapeHtml(thumbUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
            <div class="track-details">
                <span class="track-title" title="${safeTitle}">${safeTitle}</span>
                <span class="track-sub">${isPlaying ? '▶ Now Playing' : 'Tap to play'}</span>
            </div>
            <div class="track-btn-group">
                <button class="track-btn fav ${isFav ? 'active' : ''}" title="${isFav ? 'Unlike' : 'Like'}">
                    ${YT_ICONS.like(isFav)}
                </button>
                <button class="track-btn playlist-add" title="Save to Playlist">
                    ${YT_ICONS.watchLater(false)}
                </button>
                <button class="track-btn queue-add" title="Add to Queue">
                    ${YT_ICONS.queue()}
                </button>
                ${options.canDelete ? `<button class="track-btn delete-btn" title="Delete">🗑️</button>` : ''}
            </div>
        `;

        const imgEl = div.querySelector('.track-thumb');
        attachThumbnailFallback(imgEl, track.videoId);

        // Click row to play
        div.addEventListener('click', (e) => {
            if (e.target.closest('.track-btn')) return;
            playTrack(track);
        });

        // Favorite button
        div.querySelector('.fav').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavorite(track);
        });

        // Add to custom playlist button
        div.querySelector('.playlist-add').addEventListener('click', (e) => {
            e.stopPropagation();
            addTrackToCustomPlaylist(track);
        });

        // Queue button
        div.querySelector('.queue-add').addEventListener('click', (e) => {
            e.stopPropagation();
            addToQueue(track);
        });

        // Delete button
        if (options.canDelete) {
            div.querySelector('.delete-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof options.onDelete === 'function') {
                    options.onDelete(track.videoId);
                } else {
                    deleteSaved(track.videoId);
                }
            });
        }

        return div;
    }

    function matchesSearch(track, term) {
        if (!term) return true;
        const q = term.toLowerCase();
        return (track.title || '').toLowerCase().includes(q) ||
               (track.videoId || '').toLowerCase().includes(q) ||
               (track._libName || '').toLowerCase().includes(q);
    }

    // Live YouTube Search & Trending API (local test server on :3001, or Cloudflare Worker in prod)
    const SONORA_YT_API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? `${window.location.protocol}//${window.location.hostname}:3001`
        : 'https://sonora-yt-search.vayutripathi.workers.dev';

    const liveSearchCache = new Map();
    const liveSearchShortsCache = new Map();

    const liveRelatedCache = new Map();
    const livePlaylistCache = new Map();

    async function fetchLiveYouTubeSearch(query, page = 1, sort = '', filter = '') {
        if (!SONORA_YT_API_BASE || !query) return [];
        const p = Math.max(1, Number(page) || 1);
        const s = String(sort || '').toLowerCase();
        const f = String(filter || '').toLowerCase();
        const cacheKey = `${query.toLowerCase()}::p${p}::s${s}::f${f}`;
        if (liveSearchCache.has(cacheKey)) {
            return liveSearchCache.get(cacheKey);
        }
        try {
            const pageQs = p > 1 ? `&page=${p}` : '';
            const sortQs = s ? `&sort=${encodeURIComponent(s)}` : '';
            const filterQs = f && f !== 'all' ? `&filter=${encodeURIComponent(f)}` : '';
            const res = await fetch(`${SONORA_YT_API_BASE}/search?q=${encodeURIComponent(query)}${pageQs}${sortQs}${filterQs}`);
            if (!res.ok) return [];
            const data = await res.json();
            let items = Array.isArray(data.items) ? data.items : [];
            // If older worker ignored page > 1 and returned identical items, fetch complementary variation
            if (p > 1 && !data.page) {
                const suffix = p === 2 ? ' official' : (p === 3 ? ' latest' : ' hits');
                const altRes = await fetch(`${SONORA_YT_API_BASE}/search?q=${encodeURIComponent(query + suffix)}`);
                if (altRes.ok) {
                    const altData = await altRes.json();
                    if (altData && Array.isArray(altData.items)) items = altData.items;
                }
            }
            if (Array.isArray(data.shorts) && data.shorts.length) {
                liveSearchShortsCache.set(query.toLowerCase(), data.shorts);
            }
            if (items.length) liveSearchCache.set(cacheKey, items);
            return items;
        } catch {
            return [];
        }
    }

    async function fetchLiveYouTubeRelated(videoId, page = 1, seed = '', fallbackQ = '') {
        if (!SONORA_YT_API_BASE || !videoId) return { items: [], hasMore: false, page };
        const safePage = Math.max(1, page || 1);
        const cacheKey = `${videoId}::p${safePage}::${seed || ''}`;
        if (liveRelatedCache.has(cacheKey)) return liveRelatedCache.get(cacheKey);
        try {
            const params = new URLSearchParams({ v: videoId, page: String(safePage) });
            if (seed) params.set('seed', seed);
            if (fallbackQ) params.set('q', fallbackQ);
            const res = await fetch(`${SONORA_YT_API_BASE}/related?${params.toString()}`);
            if (!res.ok) return { items: [], hasMore: false, page: safePage };
            const data = await res.json();
            const items = Array.isArray(data.items) ? data.items : [];
            const out = {
                items,
                page: data.page || safePage,
                hasMore: typeof data.hasMore === 'boolean' ? data.hasMore : (safePage < 5 && items.length > 0)
            };
            if (items.length) liveRelatedCache.set(cacheKey, out);
            return out;
        } catch {
            return { items: [], hasMore: false, page: safePage };
        }
    }

    async function fetchLiveYouTubePlaylist(playlistId, firstVideoId = '', afterVideoId = '', startIndex = 0) {
        if (!SONORA_YT_API_BASE || !playlistId) return { title: '', totalVideos: 0, hasMore: false, nextCursorVideoId: '', items: [] };
        const cacheKey = `${playlistId}::${afterVideoId || 'start'}::${startIndex}`;
        if (livePlaylistCache.has(cacheKey)) return livePlaylistCache.get(cacheKey);
        try {
            const params = new URLSearchParams({ list: playlistId, ps: '100' });
            if (firstVideoId) params.set('v', firstVideoId);
            if (afterVideoId) params.set('after', afterVideoId);
            if (startIndex > 0) params.set('startIndex', String(startIndex));
            const res = await fetch(`${SONORA_YT_API_BASE}/playlist?${params.toString()}`);
            if (!res.ok) return { title: '', totalVideos: 0, hasMore: false, nextCursorVideoId: '', items: [] };
            const data = await res.json();
            const items = Array.isArray(data.items) ? data.items : [];
            const totalVideos = data.totalVideos || items.length;
            const out = {
                playlistId,
                title: data.title || '',
                totalVideos,
                hasMore: Boolean(data.hasMore) || (items.length > 0 && (startIndex + items.length) < totalVideos),
                nextCursorVideoId: data.nextCursorVideoId || (items.length ? items[items.length - 1].videoId : ''),
                items
            };
            if (out.items.length) livePlaylistCache.set(cacheKey, out);
            return out;
        } catch {
            return { title: '', totalVideos: 0, hasMore: false, nextCursorVideoId: '', items: [] };
        }
    }

    function createLiveSkeletonGrid(count = 6) {
        const grid = document.createElement('div');
        grid.className = 'yt-live-grid-3';
        for (let i = 0; i < count; i++) {
            const card = document.createElement('div');
            card.className = 'yt-skel-card';
            card.innerHTML = `
                <div class="yt-skel-thumb yt-skel-shimmer"></div>
                <div class="yt-skel-line yt-skel-shimmer"></div>
                <div class="yt-skel-line short yt-skel-shimmer"></div>
            `;
            grid.appendChild(card);
        }
        return grid;
    }

    function createLiveThumbnailGrid3(items, onSelectTrack) {
        const grid = document.createElement('div');
        grid.className = 'yt-live-grid-3';
        items.forEach(yt => {
            const isPl = Boolean(yt.isPlaylist && yt.playlistId);
            const track = {
                id: isPl ? `ytpl-${yt.playlistId}` : `ytlive-${yt.videoId}`,
                videoId: yt.videoId,
                isPlaylist: isPl,
                playlistId: yt.playlistId || '',
                videoCount: yt.videoCount || '',
                title: yt.title || `YouTube Video (${yt.videoId})`,
                category: yt.channel || 'YouTube',
                channel: yt.channel || 'YouTube',
                duration: yt.duration || '',
                thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
            };
            const card = document.createElement('article');
            card.className = `yt-live-card${isPl ? ' is-playlist-card' : ''}`;
            const isFav = STATE.favorites.includes(track.videoId);
            const isSaved = STATE.items.some(i => i.videoId === track.videoId);
            card.innerHTML = `
                <div class="yt-live-thumb-wrap">
                    <img src="${escapeHtml(track.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                    ${isPl
                        ? `<span class="yt-live-dur yt-live-pl-badge">📚 ${escapeHtml(track.videoCount || 'Playlist')}</span>`
                        : (track.duration ? `<span class="yt-live-dur">${escapeHtml(track.duration)}</span>` : '')}
                </div>
                <div class="yt-live-meta">
                    <div class="yt-live-title">${escapeHtml(track.title)}</div>
                    <div class="yt-live-channel">${escapeHtml(track.channel)}${isPl ? ' · Full Playlist' : ''}</div>
                </div>
                <div class="yt-live-actions">
                    <button type="button" class="yt-live-act-btn yt-live-like${isFav ? ' is-active-like' : ''}" title="${isFav ? 'Unlike' : 'Like'}">${YT_ICONS.like(isFav)}</button>
                    <button type="button" class="yt-live-act-btn yt-live-save${isSaved ? ' is-active-save' : ''}" title="${isSaved ? 'Saved in Watch Later' : 'Save to Watch Later'}">${YT_ICONS.watchLater(isSaved)}</button>
                    <button type="button" class="yt-live-act-btn yt-live-queue" title="Add to Queue">${YT_ICONS.queue()}</button>
                </div>
            `;
            attachThumbnailFallback(card.querySelector('img'), track.videoId);
            card.addEventListener('click', (e) => {
                if (e.target.closest('.yt-live-actions')) return;
                if (typeof onSelectTrack === 'function') onSelectTrack(track);
                else playTrack(track);
            });
            card.querySelector('.yt-live-like').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleFavorite(track);
            });
            card.querySelector('.yt-live-save').addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = STATE.items.findIndex(i => i.videoId === track.videoId);
                if (idx > -1) {
                    STATE.items.splice(idx, 1);
                    showToast('Removed from Saved');
                } else {
                    STATE.items.unshift(track);
                    if (window.SonoraKeywordStore) window.SonoraKeywordStore.addInterestFromVideo(track, 'watchLater');
                    showToast('Saved to library 🔖');
                }
                saveState();
                renderAll();
            });
            card.querySelector('.yt-live-queue').addEventListener('click', (e) => {
                e.stopPropagation();
                addToQueue(track);
            });
            grid.appendChild(card);
        });
        return grid;
    }

    const CLIENT_CATEGORY_QUERIES = {
        trending: 'trending videos india music entertainment 2026',
        music: 'latest bollywood punjabi hit songs 2026',
        podcast: 'best hindi english podcasts interviews 2026',
        comedy: 'stand up comedy india funny videos 2026',
        live: 'lofi music live stream india news live',
        subs: 'T-Series Sony Music India Tips Official latest songs 2026'
    };

    async function fetchLiveYouTubeShorts(page = 1, topic = '', forceRefresh = false) {
        if (!SONORA_YT_API_BASE) return { items: [], page: 1, hasMore: false, topic: '' };
        const p = Math.max(1, Math.min(8, Number(page) || 1));
        const cleanTopic = String(topic || '').trim();
        try {
            const qs = `?category=shorts&page=${p}${cleanTopic ? `&topic=${encodeURIComponent(cleanTopic)}` : ''}${forceRefresh ? '&refresh=1' : ''}`;
            const res = await fetch(`${SONORA_YT_API_BASE}/feed${qs}`);
            if (res.ok) {
                const data = await res.json();
                if (data && Array.isArray(data.items) && data.items.length) {
                    return {
                        items: data.items,
                        page: data.page || p,
                        hasMore: Boolean(data.hasMore),
                        topic: data.topic || cleanTopic
                    };
                }
            }
        } catch {}

        // Fallback via /search if Cloudflare Worker has not yet been redeployed with /feed?category=shorts
        try {
            const q = cleanTopic ? `${cleanTopic} #shorts` : 'trending shorts india 2026 #shorts';
            const fallbackItems = await fetchLiveYouTubeSearch(q, p);
            const normalized = (fallbackItems || [])
                .filter(v => v && v.videoId && !v.isPlaylist)
                .map(v => ({ ...v, isShort: true, duration: 'Shorts' }));
            return {
                items: normalized,
                page: p,
                hasMore: p < 4 && normalized.length > 0,
                topic: cleanTopic
            };
        } catch {}
        return { items: [], page: p, hasMore: false, topic: cleanTopic };
    }

    async function fetchLiveYouTubeFeed(category = 'home', forceRefresh = false, page = 1) {
        if (!SONORA_YT_API_BASE) return { items: [], trending: [], region: '', category, page: 1, hasMore: false };
        const p = Math.max(1, Number(page) || 1);
        try {
            const qs = `?category=${encodeURIComponent(category)}&page=${p}${forceRefresh ? '&refresh=1' : ''}`;
            const res = await fetch(`${SONORA_YT_API_BASE}/feed${qs}`);
            if (res.ok) {
                const data = await res.json();
                if (data && Array.isArray(data.items) && data.items.length) {
                    return {
                        category: data.category || category,
                        region: data.region || '',
                        page: data.page || p,
                        hasMore: Boolean(data.hasMore),
                        updatedAt: data.updatedAt || '',
                        trending: Array.isArray(data.trending) ? data.trending : [],
                        items: data.items
                    };
                }
            }
        } catch {}

        // Automatic fallback if the deployed Cloudflare Worker only has /search & /trending
        try {
            if (category === 'home') {
                const [trRes, music, podcast, comedy] = await Promise.all([
                    fetchLiveYouTubeTrending(forceRefresh),
                    fetchLiveYouTubeSearch(CLIENT_CATEGORY_QUERIES.music),
                    fetchLiveYouTubeSearch(CLIENT_CATEGORY_QUERIES.podcast),
                    fetchLiveYouTubeSearch(CLIENT_CATEGORY_QUERIES.comedy)
                ]);
                const trending = (trRes && Array.isArray(trRes.items)) ? trRes.items : [];
                const seen = new Set();
                const mixed = [];
                const pools = [
                    { list: trending, tag: 'Trending' },
                    { list: music || [], tag: 'Music' },
                    { list: podcast || [], tag: 'Podcast' },
                    { list: comedy || [], tag: 'Comedy' }
                ];
                const maxLen = Math.max(...pools.map(p => p.list.length));
                for (let i = 0; i < maxLen; i++) {
                    for (const p of pools) {
                        const v = p.list[i];
                        if (v && v.videoId && !seen.has(v.videoId)) {
                            seen.add(v.videoId);
                            mixed.push({ ...v, category: p.tag });
                        }
                    }
                }
                return {
                    category: 'home',
                    region: (trRes && trRes.region) || '',
                    updatedAt: new Date().toISOString(),
                    trending: trending.slice(0, 12),
                    items: mixed
                };
            }
            const q = CLIENT_CATEGORY_QUERIES[category] || CLIENT_CATEGORY_QUERIES.trending;
            const items = await fetchLiveYouTubeSearch(q);
            return {
                category,
                region: '',
                updatedAt: new Date().toISOString(),
                trending: [],
                items: Array.isArray(items) ? items : []
            };
        } catch {
            return { items: [], trending: [], region: '', category };
        }
    }

    async function fetchLiveYouTubeTrending(forceRefresh = false) {
        if (!SONORA_YT_API_BASE) return { items: [], region: '', source: '' };
        try {
            const qs = forceRefresh ? '?refresh=1' : '';
            const res = await fetch(`${SONORA_YT_API_BASE}/trending${qs}`);
            if (!res.ok) return { items: [], region: '', source: '' };
            const data = await res.json();
            return {
                items: Array.isArray(data.items) ? data.items : [],
                region: data.region || '',
                source: data.source || '',
                updatedAt: data.updatedAt || ''
            };
        } catch {
            return { items: [], region: '', source: '' };
        }
    }

    function createEmptySearchBox(term) {
        const box = document.createElement('div');
        box.className = 'empty-tab-box';
        box.innerHTML = `
            <span>No saved songs match "${escapeHtml(term)}"</span>
            <small>Try another keyword or search YouTube directly</small>
            <button type="button" class="yt-search-external-btn">🔍 Search "${escapeHtml(term)}" on YouTube ↗</button>
        `;
        box.querySelector('.yt-search-external-btn').addEventListener('click', () => {
            window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(term)}`, '_blank', 'noopener,noreferrer');
        });
        return box;
    }

    function syncCollectionGridUI(totalCount) {
        const expanded = Boolean(STATE.isCollectionGridExpanded);
        if (DOM.librarySelectorWrap) {
            DOM.librarySelectorWrap.classList.toggle('is-grid-expanded', expanded);
        }
        if (DOM.toggleChipsGridBtn) {
            DOM.toggleChipsGridBtn.classList.toggle('active', expanded);
            DOM.toggleChipsGridBtn.setAttribute('aria-expanded', String(expanded));
        }
        if (DOM.gridToggleIcon) {
            DOM.gridToggleIcon.textContent = expanded ? '▴' : '⊞';
        }
        if (DOM.gridToggleText) {
            const count = typeof totalCount === 'number' ? totalCount : getAllLibraries().length;
            DOM.gridToggleText.textContent = expanded ? 'Less' : `All (${count})`;
        }
    }

    function renderLibraryTabs() {
        if (!DOM.libraryTabs) return;
        DOM.libraryTabs.innerHTML = '';
        const allLibraries = getAllLibraries();
        syncCollectionGridUI(allLibraries.length);

        allLibraries.forEach(lib => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isRegional = Boolean(STATE.regionalSpotlightId && lib.id === STATE.regionalSpotlightId);
            const isAudioChip = Boolean(lib.audioCollection);
            btn.className = `playlist-chip ${lib.id === STATE.activeLibraryId ? 'active' : ''} ${isRegional ? 'featured-regional' : ''} ${isAudioChip ? 'audio-collection-chip' : ''}`;

            const label = document.createElement('span');
            label.className = 'chip-name';
            label.textContent = `${lib.custom ? '📁 ' : ''}${lib.name}`;
            btn.appendChild(label);

            const badge = document.createElement('span');
            badge.className = 'chip-badge';
            badge.textContent = String((lib.videos || []).length);
            btn.appendChild(badge);

            if (lib.custom) {
                const del = document.createElement('span');
                del.className = 'playlist-chip-del';
                del.title = `Delete "${lib.name}" library`;
                del.textContent = '×';
                del.addEventListener('click', (e) => {
                    e.stopPropagation();
                    deleteCustomPlaylist(lib.id);
                });
                btn.appendChild(del);
            }

            btn.addEventListener('click', () => {
                STATE.activeLibraryId = lib.id;
                if (STATE.experienceMode === 'audio') {
                    STATE.activeAudioLibraryId = lib.id;
                } else {
                    STATE.activeVideoLibraryId = lib.id;
                }
                if (STATE.isCollectionGridExpanded) {
                    STATE.isCollectionGridExpanded = false;
                }
                renderLibraryTabs();
                renderLibrary();
            });
            DOM.libraryTabs.appendChild(btn);
        });

        requestAnimationFrame(() => {
            try {
                const activeChip = DOM.libraryTabs.querySelector('.playlist-chip.active');
                if (activeChip && !STATE.isCollectionGridExpanded) {
                    activeChip.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }
            } catch (e) {}
        });

        const activeLib = getActiveLibrary();
        if (DOM.libraryAddSongInput && activeLib) {
            DOM.libraryAddSongInput.placeholder = `Paste YouTube link(s) to add to "${activeLib.name}"…`;
        }
    }

    function renderLibrary() {
        if (!DOM.libraryList) return;
        DOM.libraryList.innerHTML = '';

        const activeLib = getActiveLibrary();
        const videos = (activeLib && activeLib.videos) || [];

        if (DOM.libraryCount) DOM.libraryCount.textContent = String(videos.length);

        if (STATE.searchTerm) {
            let filtered = videos.filter(v => matchesSearch(v, STATE.searchTerm));
            // If searching and active library has 0 matches, search across all libraries so user finds their song
            if (!filtered.length) {
                const seen = new Set();
                getAllLibraries().forEach(lib => {
                    (lib.videos || []).forEach(v => {
                        if (!seen.has(v.videoId) && matchesSearch({ ...v, _libName: lib.name }, STATE.searchTerm)) {
                            seen.add(v.videoId);
                            filtered.push(v);
                        }
                    });
                });
            }
            const hasLiveForTerm = STATE.liveSearchResults && STATE.liveSearchResults.query === STATE.searchTerm;
            if (!filtered.length && !hasLiveForTerm) {
                DOM.libraryList.appendChild(createEmptySearchBox(STATE.searchTerm));
                return;
            }
            filtered.forEach(track => {
                DOM.libraryList.appendChild(createTrackItem(track, {
                    canDelete: Boolean(activeLib.custom || activeLib.isAllSongs),
                    onDelete: (videoId) => {
                        if (activeLib.custom) {
                            removeTrackFromPlaylist(activeLib.id, videoId);
                        } else {
                            deleteSaved(videoId);
                        }
                    }
                }));
            });
            if (hasLiveForTerm) {
                const hdr = document.createElement('div');
                hdr.className = 'yt-live-header';
                if (STATE.liveSearchResults.loading) {
                    hdr.innerHTML = `<span>⚡ Finding YouTube Videos…</span>`;
                    DOM.libraryList.appendChild(hdr);
                    DOM.libraryList.appendChild(createLiveSkeletonGrid(6));
                } else if (STATE.liveSearchResults.items.length) {
                    hdr.innerHTML = `<span>🌐 Live YouTube Results (${STATE.liveSearchResults.items.length})</span>`;
                    DOM.libraryList.appendChild(hdr);
                    DOM.libraryList.appendChild(createLiveThumbnailGrid3(STATE.liveSearchResults.items));
                }
            }
            return;
        }

        if (!videos.length) {
            const hint = activeLib && activeLib.custom
                ? `Paste YouTube link(s) in the "Add Song" bar above to add songs to "${activeLib.name}"`
                : 'Create a library with "➕ Create Library" or paste a YouTube URL above to add songs';
            DOM.libraryList.innerHTML = `<div class="empty-tab-box"><span>"${escapeHtml(activeLib ? activeLib.name : 'Library')}" is empty</span><small>${escapeHtml(hint)}</small></div>`;
            return;
        }

        videos.forEach(track => {
            DOM.libraryList.appendChild(createTrackItem(track, {
                canDelete: Boolean(activeLib.custom || activeLib.isAllSongs),
                onDelete: (videoId) => {
                    if (activeLib.custom) {
                        removeTrackFromPlaylist(activeLib.id, videoId);
                    } else {
                        deleteSaved(videoId);
                    }
                }
            }));
        });
    }

    function renderQueue() {
        if (!DOM.queueList) return;
        DOM.queueList.innerHTML = '';

        if (DOM.queueCount) DOM.queueCount.textContent = String(STATE.queue.length);

        if (!STATE.queue.length) {
            if (STATE.searchTerm) {
                DOM.queueList.appendChild(createEmptySearchBox(STATE.searchTerm));
            } else {
                DOM.queueList.innerHTML = `<div class="empty-tab-box"><span>Queue is empty</span><small>Add songs with the ➕ button</small></div>`;
            }
            return;
        }

        const filtered = STATE.queue.filter(v => matchesSearch(v, STATE.searchTerm));
        if (!filtered.length && STATE.searchTerm) {
            DOM.queueList.appendChild(createEmptySearchBox(STATE.searchTerm));
            return;
        }

        filtered.forEach((track) => {
            const idx = STATE.queue.indexOf(track);
            const item = createTrackItem(track, {
                canDelete: true,
                onDelete: () => {
                    if (idx > -1) STATE.queue.splice(idx, 1);
                    saveState();
                    renderQueue();
                }
            });
            DOM.queueList.appendChild(item);
        });
    }

    function renderSaved() {
        if (!DOM.savedList) return;
        DOM.savedList.innerHTML = '';

        if (DOM.savedCount) DOM.savedCount.textContent = String(STATE.items.length);

        if (!STATE.items.length) {
            if (STATE.searchTerm) {
                DOM.savedList.appendChild(createEmptySearchBox(STATE.searchTerm));
            } else {
                DOM.savedList.innerHTML = `<div class="empty-tab-box"><span>No saved links yet</span><small>Paste a YouTube URL on the left and tap "Play Now"</small></div>`;
            }
            return;
        }

        const filtered = STATE.items.filter(v => matchesSearch(v, STATE.searchTerm));
        if (!filtered.length && STATE.searchTerm) {
            DOM.savedList.appendChild(createEmptySearchBox(STATE.searchTerm));
            return;
        }

        filtered.forEach(track => {
            DOM.savedList.appendChild(createTrackItem(track, { canDelete: true }));
        });
    }

    function renderFavorites() {
        if (!DOM.favoritesList) return;
        DOM.favoritesList.innerHTML = '';

        const allKnown = [...STATE.items, ...STATE.history];
        getAllLibraries().forEach(l => {
            if (l.videos) allKnown.push(...l.videos);
        });

        const favTracks = STATE.favorites.map(favId => {
            return allKnown.find(t => t.videoId === favId) || {
                videoId: favId,
                title: `YouTube Video · ${favId}`,
                thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(favId)}/hqdefault.jpg`
            };
        });

        if (DOM.favoritesCount) DOM.favoritesCount.textContent = String(favTracks.length);

        if (!favTracks.length) {
            if (STATE.searchTerm) {
                DOM.favoritesList.appendChild(createEmptySearchBox(STATE.searchTerm));
            } else {
                DOM.favoritesList.innerHTML = `<div class="empty-tab-box"><span>No favorite tracks</span><small>Heart any song to save it here</small></div>`;
            }
            return;
        }

        const filtered = favTracks.filter(v => matchesSearch(v, STATE.searchTerm));
        if (!filtered.length && STATE.searchTerm) {
            DOM.favoritesList.appendChild(createEmptySearchBox(STATE.searchTerm));
            return;
        }

        filtered.forEach(track => {
            DOM.favoritesList.appendChild(createTrackItem(track));
        });
    }

    function renderHistory() {
        if (!DOM.historyList) return;
        DOM.historyList.innerHTML = '';

        if (DOM.historyCount) DOM.historyCount.textContent = String(STATE.history.length);

        if (!STATE.history.length) {
            if (STATE.searchTerm) {
                DOM.historyList.appendChild(createEmptySearchBox(STATE.searchTerm));
            } else {
                DOM.historyList.innerHTML = `<div class="empty-tab-box"><span>No watch history</span><small>Played tracks will appear here</small></div>`;
            }
            return;
        }

        const filtered = STATE.history.filter(v => matchesSearch(v, STATE.searchTerm));
        if (!filtered.length && STATE.searchTerm) {
            DOM.historyList.appendChild(createEmptySearchBox(STATE.searchTerm));
            return;
        }

        filtered.forEach(track => {
            DOM.historyList.appendChild(createTrackItem(track));
        });
    }

    function getSuggestedTracks() {
        const pool = [];
        const seen = new Set();
        if (STATE.activeVideoId) {
            seen.add(STATE.activeVideoId);
        }

        const addTrack = (track, sourceLabel, priority = 0) => {
            if (!track || !track.videoId) return;
            if (seen.has(track.videoId)) return;
            seen.add(track.videoId);
            pool.push({
                track,
                sourceLabel,
                priority
            });
        };

        // 1. Current active library (if any)
        const activeLib = getActiveLibrary();
        if (activeLib && activeLib.videos) {
            activeLib.videos.forEach(v => addTrack(v, activeLib.name || 'Current Vibe', 10));
        }

        // 2. Curated libraries for current experience mode
        getAllLibraries().forEach(lib => {
            (lib.videos || []).forEach(v => addTrack(v, lib.name || 'Featured', 5));
        });

        // 3. User custom playlists
        (STATE.customPlaylists || []).forEach(p => {
            (p.videos || []).forEach(v => addTrack(v, p.name || 'My Playlist', 7));
        });

        // 4. Saved items & favorites & history
        (STATE.items || []).forEach(v => addTrack(v, 'Saved', 4));
        (STATE.favorites || []).forEach(v => addTrack(v, 'Favorite', 6));
        (STATE.history || []).forEach(v => addTrack(v, 'Recent', 3));

        // Keyword relevance matching if activeTrack has title
        const currentTitle = (STATE.activeTrack?.title || '').toLowerCase();
        const keywords = currentTitle
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length >= 4 && !['song', 'video', 'music', 'official', 'lyrics', 'audio', 'deluxe', 'hindi'].includes(w));

        pool.forEach(item => {
            const itemTitle = (item.track.title || '').toLowerCase();
            let matchScore = 0;
            keywords.forEach(kw => {
                if (itemTitle.includes(kw)) matchScore += 15;
            });
            item.priority += matchScore;
        });

        // Sort descending by priority
        pool.sort((a, b) => b.priority - a.priority);

        return pool.slice(0, 10).map(p => ({ ...p.track, sourceLabel: p.sourceLabel }));
    }

    function renderSuggestions() {
        if (!DOM.suggestedList) return;
        const tracks = getSuggestedTracks();
        if (tracks.length === 0) {
            if (DOM.suggestedCard) DOM.suggestedCard.style.display = 'none';
            return;
        }
        if (DOM.suggestedCard) DOM.suggestedCard.style.display = 'flex';

        if (DOM.suggestedBadge) {
            DOM.suggestedBadge.textContent = STATE.activeTrack ? 'Vibe Picks' : 'Hot Picks';
        }

        DOM.suggestedList.innerHTML = tracks.map(t => {
            const thumb = escapeHtml(getPrimaryThumbnail(t));
            const safeVid = escapeHtml(t.videoId || '');
            const title = escapeHtml(t.title || 'Music Track');
            const source = escapeHtml(t.sourceLabel || 'Sonora');
            return `
                <div class="suggested-item" data-video-id="${safeVid}" title="${title}">
                    <div class="suggested-thumb-wrap">
                        <img src="${thumb}" alt="${title}" class="suggested-thumb" loading="lazy" onerror="this.src='favicon.png'">
                        <div class="suggested-play-overlay">▶</div>
                    </div>
                    <div class="suggested-info">
                        <span class="suggested-song-title">${title}</span>
                        <span class="suggested-song-source">${source}</span>
                    </div>
                </div>
            `;
        }).join('');

        // Attach click handlers to play track directly in Sonora
        DOM.suggestedList.querySelectorAll('.suggested-item').forEach(el => {
            el.addEventListener('click', () => {
                const vid = el.getAttribute('data-video-id');
                const track = tracks.find(t => t.videoId === vid);
                if (track) {
                    playTrack(track);
                    showToast(`Playing ${track.title || 'track'} 🎶`);
                    if (window.innerWidth <= 768 && DOM.playerContainer) {
                        DOM.playerContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                }
            });
        });
    }

    function renderAll() {
        syncModeButtonUI();
        syncPlayerIdleState();
        syncExperienceModeUI();
        renderLibraryTabs();
        renderLibrary();
        renderQueue();
        renderSaved();
        renderFavorites();
        renderHistory();
        renderSuggestions();
        if (typeof window._syncSearchButtonState === 'function') {
            window._syncSearchButtonState();
        }
        if (typeof window._syncYouTubeMobileUI === 'function') {
            window._syncYouTubeMobileUI();
        }
    }

    // -------------------------------------------------------------------------
    // 5. EVENT LISTENERS
    // -------------------------------------------------------------------------
    function initEvents() {
        // Experience Mode Switcher (Video & Audio vs Spotify Pure Audio Mode)
        if (DOM.expModeVideoBtn) {
            DOM.expModeVideoBtn.addEventListener('click', () => setExperienceMode('video'));
        }
        if (DOM.expModeAudioBtn) {
            DOM.expModeAudioBtn.addEventListener('click', () => setExperienceMode('audio'));
        }

        // Audio Collection Category Filter Chips (Trending, Most Viewed, Latest, Artists, Moods)
        if (DOM.audioCatFilterBar) {
            const catChips = DOM.audioCatFilterBar.querySelectorAll('.audio-cat-chip');
            catChips.forEach(chip => {
                chip.addEventListener('click', () => {
                    const cat = chip.dataset.audioCat || 'all';
                    STATE.activeAudioCategory = cat;
                    catChips.forEach(c => c.classList.toggle('active', c === chip));
                    const libs = getAllLibraries();
                    if (libs.length > 0 && !libs.some(l => l.id === STATE.activeLibraryId)) {
                        STATE.activeLibraryId = libs[0].id;
                        STATE.activeAudioLibraryId = libs[0].id;
                    }
                    renderLibraryTabs();
                    renderLibrary();
                });
            });
        }

        // Toggle Collection / Library 2-Column Bento Grid vs Horizontal Strip
        if (DOM.toggleChipsGridBtn) {
            DOM.toggleChipsGridBtn.addEventListener('click', () => {
                STATE.isCollectionGridExpanded = !STATE.isCollectionGridExpanded;
                syncCollectionGridUI();
                if (!STATE.isCollectionGridExpanded && DOM.libraryTabs) {
                    requestAnimationFrame(() => {
                        try {
                            const activeChip = DOM.libraryTabs.querySelector('.playlist-chip.active');
                            if (activeChip) activeChip.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                        } catch (e) {}
                    });
                }
            });
        }

        // Spotify Pure Audio Deck Controls
        if (DOM.audioPlayPauseBtn) {
            DOM.audioPlayPauseBtn.addEventListener('click', toggleAudioPlayPause);
        }
        if (DOM.audioArtworkWrap) {
            DOM.audioArtworkWrap.addEventListener('click', toggleAudioPlayPause);
        }
        if (DOM.audioPrevBtn) {
            DOM.audioPrevBtn.addEventListener('click', () => playPrevious());
        }
        if (DOM.audioNextBtn) {
            DOM.audioNextBtn.addEventListener('click', () => playNext());
        }
        if (DOM.audioRepeatBtn) {
            DOM.audioRepeatBtn.addEventListener('click', () => {
                STATE.repeatOne = !STATE.repeatOne;
                syncAudioDeckUI();
                showToast(STATE.repeatOne ? '🔁 Repeat Current Track: ON' : '🔁 Repeat Current Track: OFF');
            });
        }
        if (DOM.audioShuffleBtn) {
            DOM.audioShuffleBtn.addEventListener('click', () => {
                if (STATE.queue.length >= 2) {
                    shuffleQueue();
                } else {
                    const activeLib = getActiveLibrary();
                    const videos = (activeLib && activeLib.videos && activeLib.videos.length) ? [...activeLib.videos] : [...STATE.items];
                    if (videos.length > 0) {
                        for (let i = videos.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [videos[i], videos[j]] = [videos[j], videos[i]];
                        }
                        const [first, ...rest] = videos;
                        STATE.queue = rest;
                        saveState();
                        playTrack(first);
                        showToast('🔀 Shuffling & playing tracks!');
                    }
                }
            });
        }
        if (DOM.audioFavBtn) {
            DOM.audioFavBtn.addEventListener('click', () => {
                if (STATE.activeTrack) {
                    toggleFavorite(STATE.activeTrack);
                    syncAudioDeckUI();
                }
            });
        }
        if (DOM.audioSeekSlider) {
            DOM.audioSeekSlider.addEventListener('input', (e) => {
                STATE.isSeeking = true;
                const dur = STATE.lastDuration || 0;
                if (dur > 0 && DOM.audioTimeCurrent) {
                    const previewSec = (Number(e.target.value) / 1000) * dur;
                    DOM.audioTimeCurrent.textContent = formatSeconds(previewSec);
                }
            });
            DOM.audioSeekSlider.addEventListener('change', (e) => {
                const dur = STATE.lastDuration || 0;
                if (dur > 0) {
                    const targetSec = (Number(e.target.value) / 1000) * dur;
                    STATE.lastPosition = targetSec;
                    sendIframeCommand('seekTo', [targetSec, true]);
                }
                STATE.isSeeking = false;
                syncAudioSeekUI();
            });
        }
        if (DOM.audioVolSlider) {
            DOM.audioVolSlider.addEventListener('input', (e) => {
                const vol = Math.max(0, Math.min(100, Number(e.target.value)));
                STATE.volume = vol;
                STATE.isMuted = (vol === 0);
                if (STATE.isMuted) {
                    sendIframeCommand('mute');
                } else {
                    sendIframeCommand('unMute');
                    sendIframeCommand('setVolume', [vol]);
                }
                syncAudioDeckUI();
            });
        }
        if (DOM.audioMuteBtn) {
            DOM.audioMuteBtn.addEventListener('click', () => {
                STATE.isMuted = !STATE.isMuted;
                if (STATE.isMuted) {
                    sendIframeCommand('mute');
                } else {
                    if (STATE.volume === 0) STATE.volume = 80;
                    sendIframeCommand('unMute');
                    sendIframeCommand('setVolume', [STATE.volume]);
                }
                syncAudioDeckUI();
            });
        }
        if (DOM.audioVolDownBtn) {
            DOM.audioVolDownBtn.addEventListener('click', () => {
                const nextVol = Math.max(0, (STATE.isMuted ? 0 : STATE.volume) - 10);
                STATE.volume = nextVol;
                STATE.isMuted = (nextVol === 0);
                if (STATE.isMuted) {
                    sendIframeCommand('mute');
                } else {
                    sendIframeCommand('unMute');
                    sendIframeCommand('setVolume', [nextVol]);
                }
                syncAudioDeckUI();
                showToast(`🔉 Volume: ${nextVol}%`);
            });
        }
        if (DOM.audioVolUpBtn) {
            DOM.audioVolUpBtn.addEventListener('click', () => {
                const nextVol = Math.min(100, (STATE.isMuted ? 0 : STATE.volume) + 10);
                STATE.volume = nextVol;
                STATE.isMuted = false;
                sendIframeCommand('unMute');
                sendIframeCommand('setVolume', [nextVol]);
                syncAudioDeckUI();
                showToast(`🔊 Volume: ${nextVol}%`);
            });
        }

        // Smooth local playback timer between YouTube infoDelivery ticks
        setInterval(() => {
            if (STATE.isPlaying && document.getElementById('sonora-active-iframe') && !STATE.isSeeking) {
                if (!STATE.lastDuration || STATE.lastPosition < STATE.lastDuration) {
                    STATE.lastPosition = (STATE.lastPosition || 0) + 0.5;
                    syncAudioSeekUI();
                    if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                        saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, false);
                    }
                }
            }
        }, 500);

        const flushActivePlaybackProgress = () => {
            if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
            }
        };
        window.addEventListener('pagehide', flushActivePlaybackProgress);
        window.addEventListener('beforeunload', flushActivePlaybackProgress);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) flushActivePlaybackProgress();
        });

        // Listen for YouTube IFrame Player API postMessage state changes (strict exact-origin & source validation)
        const ALLOWED_YT_ORIGINS = new Set(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
        window.addEventListener('message', (event) => {
            if (!event.origin || !ALLOWED_YT_ORIGINS.has(event.origin)) return;
            const activeFrame = document.getElementById('sonora-active-iframe');
            if (!activeFrame || event.source !== activeFrame.contentWindow) return;
            try {
                const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                if (!data) return;
                if (data.event === 'onReady') {
                    sendIframeCommand('setPlaybackQuality', [STATE.experienceMode === 'audio' ? 'small' : 'hd720']);
                    if (STATE.pendingResumeSec && STATE.pendingResumeSec >= 2) {
                        sendIframeCommand('seekTo', [Math.floor(STATE.pendingResumeSec), true]);
                    }
                    sendIframeCommand('playVideo');
                    STATE.isPlaying = true;
                    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
                    syncAudioDeckUI();
                } else if (data.event === 'infoDelivery' && data.info) {
                    if (data.info.playerState === 1) {
                        STATE.isPlaying = true;
                        if (DOM.playerContainer) DOM.playerContainer.classList.remove('is-paused');
                        if (typeof window._wakeSonoraFsControls === 'function') window._wakeSonoraFsControls();
                        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
                        syncAudioDeckUI();
                    } else if (data.info.playerState === 2) {
                        STATE.isPlaying = false;
                        if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                            saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
                        }
                        if (DOM.playerContainer) DOM.playerContainer.classList.add('is-paused');
                        if (typeof window._wakeSonoraFsControls === 'function') window._wakeSonoraFsControls(true);
                        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
                        syncAudioDeckUI();
                    } else if (data.info.playerState === 0) {
                        if (STATE.activeVideoId) {
                            saveVideoProgress(STATE.activeVideoId, 0, STATE.lastDuration, true);
                        }
                        if (STATE.repeatOne && STATE.activeTrack) {
                            sendIframeCommand('seekTo', [0, true]);
                            sendIframeCommand('playVideo');
                            STATE.lastPosition = 0;
                            STATE.isPlaying = true;
                        } else {
                            playNext();
                        }
                    }

                    // Sync video title if delivered from YouTube
                    if (data.info.videoData && data.info.videoData.title && STATE.activeTrack) {
                        if (!STATE.activeTrack.title || STATE.activeTrack.title.startsWith('Video (')) {
                            STATE.activeTrack.title = data.info.videoData.title;
                            if (DOM.nowPlayingTitle) DOM.nowPlayingTitle.textContent = data.info.videoData.title;
                            if (DOM.fsNowPlaying) DOM.fsNowPlaying.textContent = data.info.videoData.title;
                            updateMediaSession(STATE.activeTrack);
                            syncAudioDeckUI();
                        }
                    }

                    // Sync duration and current playback progress
                    if (typeof data.info.duration === 'number' && data.info.duration > 0) {
                        STATE.lastDuration = data.info.duration;
                    }
                    if (typeof data.info.currentTime === 'number') {
                        if (STATE.pendingResumeSec >= 2 && data.info.currentTime < 2 && data.info.playerState === 1) {
                            sendIframeCommand('seekTo', [Math.floor(STATE.pendingResumeSec), true]);
                            STATE.pendingResumeSec = 0;
                        } else {
                            if (STATE.pendingResumeSec >= 2 && data.info.currentTime >= STATE.pendingResumeSec - 2) {
                                STATE.pendingResumeSec = 0;
                            }
                            STATE.lastPosition = data.info.currentTime;
                            if (STATE.activeVideoId && data.info.currentTime >= 2) {
                                saveVideoProgress(STATE.activeVideoId, data.info.currentTime, STATE.lastDuration, false);
                            }
                        }
                    }
                    syncAudioSeekUI();

                    if (STATE.lastDuration && 'mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
                        try {
                            const curTime = Math.min(STATE.lastPosition, STATE.lastDuration);
                            navigator.mediaSession.setPositionState({
                                duration: STATE.lastDuration,
                                playbackRate: 1,
                                position: curTime
                            });
                        } catch {}
                    }
                } else if (data.event === 'onError') {
                    // Do NOT auto-play next video or library track when a video is unavailable/unsupported.
                    STATE.isPlaying = false;
                    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
                    if (STATE.bgAudio && !STATE.bgAudio.paused) {
                        try { STATE.bgAudio.pause(); } catch {}
                    }
                    showPlayerUnavailableOverlay('This video is unavailable', 'Try another video');
                    showToast('This video is unavailable — try another video');
                } else if (data.event === 'onStateChange') {
                    if (data.info === 1) {
                        STATE.isPlaying = true;
                        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
                        if (STATE.bgAudio && STATE.bgAudio.paused) {
                            STATE.bgAudio.play().catch(() => {});
                        }
                        syncAudioDeckUI();
                    } else if (data.info === 2) {
                        // Prevent mobile browser backgrounding / screen-lock from auto-pausing active audio
                        if (document.hidden && STATE.isPlaying && STATE.lastBackgroundAt && (Date.now() - STATE.lastBackgroundAt) < 2500) {
                            sendIframeCommand('playVideo');
                            if (STATE.bgAudio && STATE.bgAudio.paused) {
                                STATE.bgAudio.play().catch(() => {});
                            }
                            return;
                        }
                        STATE.isPlaying = false;
                        if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                            saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
                        }
                        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
                        syncAudioDeckUI();
                    } else if (data.info === 0) {
                        if (STATE.activeVideoId) {
                            saveVideoProgress(STATE.activeVideoId, 0, STATE.lastDuration, true);
                        }
                        if (STATE.repeatOne && STATE.activeTrack) {
                            sendIframeCommand('seekTo', [0, true]);
                            sendIframeCommand('playVideo');
                            STATE.lastPosition = 0;
                            STATE.isPlaying = true;
                        } else {
                            playNext();
                        }
                    }
                }
            } catch {}
        });

        // Form: Add Link (Left pane Play Now)
        if (DOM.addForm) {
            DOM.addForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const inputVal = DOM.addInput ? DOM.addInput.value.trim() : '';
                if (addSongsToLibrary(inputVal, STATE.activeLibraryId, true)) {
                    if (DOM.addInput) DOM.addInput.value = '';
                }
            });
        }

        // Quick Clipboard Paste Link Button (Mobile / iPhone / Desktop)
        const pasteBtn = document.getElementById('paste-clip-btn');
        if (pasteBtn) {
            pasteBtn.addEventListener('click', async () => {
                try {
                    if (navigator.clipboard && navigator.clipboard.readText) {
                        const text = await navigator.clipboard.readText();
                        if (text) {
                            if (DOM.addInput) DOM.addInput.value = text.trim();
                            const vid = getVideoId(text);
                            if (vid) {
                                if (addSongsToLibrary(text.trim(), STATE.activeLibraryId, true)) {
                                    if (DOM.addInput) DOM.addInput.value = '';
                                    showToast('Pasted & playing YouTube track! 🎵');
                                }
                            } else {
                                showToast('Pasted text from clipboard 📋');
                            }
                        } else {
                            showToast('Clipboard is empty 📋');
                        }
                    } else {
                        showToast('Please long-press and paste into the box 📋');
                    }
                } catch (e) {
                    showToast('Please long-press and paste into the box 📋');
                }
            });
        }

        // Toggle Add Song bar inside Library panel
        if (DOM.toggleAddSongBtn && DOM.libraryAddSongForm) {
            DOM.toggleAddSongBtn.addEventListener('click', () => {
                const isHidden = DOM.libraryAddSongForm.hasAttribute('hidden');
                if (isHidden) {
                    DOM.libraryAddSongForm.removeAttribute('hidden');
                    if (DOM.newPlaylistForm) DOM.newPlaylistForm.setAttribute('hidden', '');
                    if (DOM.libraryAddSongInput) DOM.libraryAddSongInput.focus();
                } else {
                    DOM.libraryAddSongForm.setAttribute('hidden', '');
                }
            });
        }

        if (DOM.cancelAddSongBtn && DOM.libraryAddSongForm) {
            DOM.cancelAddSongBtn.addEventListener('click', () => {
                DOM.libraryAddSongForm.setAttribute('hidden', '');
                if (DOM.libraryAddSongInput) DOM.libraryAddSongInput.value = '';
            });
        }

        // Form: Add Song(s) directly inside selected Library
        if (DOM.libraryAddSongForm) {
            DOM.libraryAddSongForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const inputVal = DOM.libraryAddSongInput ? DOM.libraryAddSongInput.value.trim() : '';
                if (addSongsToLibrary(inputVal, STATE.activeLibraryId, false)) {
                    if (DOM.libraryAddSongInput) DOM.libraryAddSongInput.value = '';
                    DOM.libraryAddSongForm.setAttribute('hidden', '');
                }
            });
        }

        function resetMiniPlayerPosition() {
            if (!DOM.playerContainer) return;
            DOM.playerContainer.style.left = '';
            DOM.playerContainer.style.top = '';
            DOM.playerContainer.style.right = '';
            DOM.playerContainer.style.bottom = '';
            DOM.playerContainer.classList.remove('is-dragging');
        }

        // Video Minimize / Expand button (Mini Player & Floating PiP mode)
        const toggleMiniPlayer = () => {
            if (!DOM.playerPane) return;
            const minimized = DOM.playerPane.classList.toggle('is-video-minimized');
            resetMiniPlayerPosition();
            if (minimized) {
                try {
                    localStorage.setItem('sonora_mini_active', 'true');
                    if (STATE.activeTrack) {
                        localStorage.setItem('sonora_active_track', JSON.stringify(STATE.activeTrack));
                        localStorage.setItem('sonora_active_video_id', STATE.activeTrack.videoId);
                    }
                } catch {}
            } else {
                try {
                    localStorage.removeItem('sonora_mini_active');
                } catch {}
            }
            if (DOM.minVideoBtn) {
                DOM.minVideoBtn.classList.toggle('active', minimized);
                DOM.minVideoBtn.innerHTML = minimized ? '▴ <span>Expand</span>' : '🗗 <span>Mini</span>';
            }
            if (minimized) {
                showToast('Mini player active 🗗 (Persistent across all games and pages in Arcade Hub!)');
            } else {
                showToast('Player expanded 📺');
            }
        };

        if (DOM.minVideoBtn) {
            DOM.minVideoBtn.addEventListener('click', toggleMiniPlayer);
        }

        function isSonoraTargetUrl(url) {
            if (!url || typeof url !== 'string') return false;
            const cleanBase = url.split('?')[0].split('#')[0].trim().toLowerCase();
            return cleanBase === 'sonora' ||
                   cleanBase === 'sonora.html' ||
                   cleanBase === '/sonora' ||
                   cleanBase === '/sonora.html' ||
                   cleanBase.endsWith('/sonora') ||
                   cleanBase.endsWith('/sonora.html');
        }

        function handleSonoraRedirect(targetUrl) {
            closeHubBrowser();
            if (DOM.playerPane && DOM.playerPane.classList.contains('is-video-minimized')) {
                toggleMiniPlayer();
            }
            if (targetUrl && typeof targetUrl === 'string' && targetUrl.includes('?')) {
                try {
                    const qIndex = targetUrl.indexOf('?');
                    const params = new URLSearchParams(targetUrl.slice(qIndex));
                    const libParam = params.get('lib');
                    if (libParam) {
                        const matched = getAllLibraries().find(l =>
                            l.id === libParam ||
                            l.id === `default-${libParam}` ||
                            l.name.toLowerCase().includes(libParam.toLowerCase())
                        );
                        if (matched) {
                            STATE.activeLibraryId = matched.id;
                            renderLibraryTabs();
                            renderLibrary();
                            showToast(`Switched to "${matched.name}" library 🎵`);
                        }
                    }
                } catch (e) {}
            }
        }

        function openHubBrowser(targetUrl = '/') {
            if (isSonoraTargetUrl(targetUrl)) {
                handleSonoraRedirect(targetUrl);
                return;
            }
            const overlay = document.getElementById('sonora-hub-overlay');
            const frame = document.getElementById('sonora-hub-frame');
            if (!overlay || !frame) return;

            const statusEl = overlay.querySelector('.sonora-hub-status');
            if (statusEl) {
                const activeTitle = (STATE.activeTrack && STATE.activeTrack.title)
                    ? String(STATE.activeTrack.title).slice(0, 42)
                    : 'Playing in Background';
                statusEl.textContent = `🎵 ${activeTitle}`;
            }

            const cleanTarget = targetUrl.includes('?') ? `${targetUrl}&in_sonora=1` : `${targetUrl}?in_sonora=1`;
            frame.src = cleanTarget;

            overlay.removeAttribute('hidden');
            showToast('Browsing Arcade Hub 🎮 (Playing in background!)');
        }

        function closeHubBrowser() {
            const overlay = document.getElementById('sonora-hub-overlay');
            const frame = document.getElementById('sonora-hub-frame');
            if (overlay) {
                overlay.setAttribute('hidden', '');
            }
            if (frame && frame.src && frame.src !== 'about:blank') {
                try { frame.src = 'about:blank'; } catch (e) {}
            }
        }

        const hubFrameEl = document.getElementById('sonora-hub-frame');
        if (hubFrameEl) {
            hubFrameEl.addEventListener('load', () => {
                try {
                    const loc = hubFrameEl.contentWindow && hubFrameEl.contentWindow.location;
                    if (loc && loc.pathname && isSonoraTargetUrl(loc.pathname)) {
                        handleSonoraRedirect(loc.href);
                    }
                } catch (e) {}
            });
        }

        window.openHubBrowser = openHubBrowser;
        window.closeHubBrowser = closeHubBrowser;
        window.handleSonoraRedirect = handleSonoraRedirect;

        function isPlayerActivelyRunning() {
            const mainPlaying = Boolean(document.getElementById('sonora-active-iframe') && STATE.activeTrack && STATE.activeVideoId && STATE.isPlaying);
            const shortPlaying = Boolean(document.getElementById('sonora-shorts-iframe'));
            return mainPlaying || shortPlaying;
        }

        // Intercept ALL ArcadeHub Home buttons (Audio header + Sonora Premium header) so actively playing video keeps running in background
        document.querySelectorAll('.home-icon-btn, #ytm-arcade-home-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                if (isPlayerActivelyRunning()) {
                    e.preventDefault();
                    openHubBrowser('/');
                }
            });
        });

        // Intercept Footer navigation links
        document.querySelectorAll('.sonora-footer a').forEach(link => {
            const href = link.getAttribute('href');
            if (href && !href.startsWith('http') && !href.startsWith('#')) {
                link.addEventListener('click', (e) => {
                    if (isSonoraTargetUrl(href)) {
                        e.preventDefault();
                        handleSonoraRedirect(href);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        return;
                    }
                    if (isPlayerActivelyRunning()) {
                        e.preventDefault();
                        const target = href === '/' ? 'index.html' : (href.endsWith('.html') ? href : href + '.html');
                        openHubBrowser(target);
                    }
                });
            }
        });

        // Close hub overlay when clicking Back to Sonora
        const hubBackBtn = document.getElementById('sonora-hub-back-btn');
        if (hubBackBtn) {
            hubBackBtn.addEventListener('click', () => {
                closeHubBrowser();
                if (DOM.playerPane && DOM.playerPane.classList.contains('is-video-minimized')) {
                    toggleMiniPlayer();
                }
            });
        }

        const miniExpandBtn = document.getElementById('mini-expand-btn');
        if (miniExpandBtn) {
            miniExpandBtn.addEventListener('click', () => {
                closeHubBrowser();
                toggleMiniPlayer();
            });
        }

        const miniPlaceholder = document.getElementById('mini-player-placeholder');
        if (miniPlaceholder) {
            miniPlaceholder.addEventListener('click', () => {
                closeHubBrowser();
                toggleMiniPlayer();
            });
        }

        // Smooth Draggable Mini Player across entire browser screen (Mouse & Touch)
        function initMiniPlayerDragging() {
            const handle = document.getElementById('mini-drag-handle');
            const container = DOM.playerContainer;
            if (!handle || !container) return;

            let isDragging = false;
            let startPointerX = 0;
            let startPointerY = 0;
            let startElemX = 0;
            let startElemY = 0;

            const onPointerDown = (e) => {
                if (!DOM.playerPane || !DOM.playerPane.classList.contains('is-video-minimized')) return;
                if (e.target.closest('#mini-expand-btn')) return;
                isDragging = true;
                startPointerX = e.clientX;
                startPointerY = e.clientY;

                const rect = container.getBoundingClientRect();
                startElemX = rect.left;
                startElemY = rect.top;

                container.style.bottom = 'auto';
                container.style.right = 'auto';
                container.style.left = `${startElemX}px`;
                container.style.top = `${startElemY}px`;
                container.classList.add('is-dragging');

                if (handle.setPointerCapture && e.pointerId != null) {
                    try { handle.setPointerCapture(e.pointerId); } catch {}
                }
                e.preventDefault();
            };

            const onPointerMove = (e) => {
                if (!isDragging) return;
                const dx = e.clientX - startPointerX;
                const dy = e.clientY - startPointerY;

                const rect = container.getBoundingClientRect();
                const w = rect.width;
                const h = rect.height;

                const maxLeft = Math.max(0, window.innerWidth - w - 6);
                const maxTop = Math.max(0, window.innerHeight - h - 6);

                const newLeft = Math.max(6, Math.min(maxLeft, startElemX + dx));
                const newTop = Math.max(6, Math.min(maxTop, startElemY + dy));

                container.style.left = `${newLeft}px`;
                container.style.top = `${newTop}px`;
            };

            const onPointerUp = (e) => {
                if (!isDragging) return;
                isDragging = false;
                container.classList.remove('is-dragging');
                if (handle.releasePointerCapture && e.pointerId != null) {
                    try { handle.releasePointerCapture(e.pointerId); } catch {}
                }
                const rect = container.getBoundingClientRect();
                try {
                    localStorage.setItem('sonora_mini_pos', JSON.stringify({ left: rect.left, top: rect.top }));
                } catch {}
            };

            handle.addEventListener('pointerdown', onPointerDown);
            window.addEventListener('pointermove', onPointerMove, { passive: true });
            window.addEventListener('pointerup', onPointerUp, { passive: true });
            window.addEventListener('pointercancel', onPointerUp, { passive: true });
        }
        initMiniPlayerDragging();

        // Custom Library Creation UI
        if (DOM.newPlaylistBtn && DOM.newPlaylistForm) {
            DOM.newPlaylistBtn.addEventListener('click', () => {
                const isHidden = DOM.newPlaylistForm.hasAttribute('hidden');
                if (isHidden) {
                    DOM.newPlaylistForm.removeAttribute('hidden');
                    if (DOM.libraryAddSongForm) DOM.libraryAddSongForm.setAttribute('hidden', '');
                    if (DOM.newPlaylistInput) DOM.newPlaylistInput.focus();
                } else {
                    DOM.newPlaylistForm.setAttribute('hidden', '');
                }
            });

            if (DOM.cancelPlaylistBtn) {
                DOM.cancelPlaylistBtn.addEventListener('click', () => {
                    DOM.newPlaylistForm.setAttribute('hidden', '');
                    if (DOM.newPlaylistInput) DOM.newPlaylistInput.value = '';
                });
            }

            DOM.newPlaylistForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const name = DOM.newPlaylistInput ? DOM.newPlaylistInput.value.trim() : '';
                if (!name) {
                    showToast('Enter a name for your library');
                    return;
                }
                createCustomPlaylist(name);
                if (DOM.newPlaylistInput) DOM.newPlaylistInput.value = '';
                DOM.newPlaylistForm.setAttribute('hidden', '');
                if (DOM.libraryAddSongForm) DOM.libraryAddSongForm.removeAttribute('hidden');
                if (DOM.libraryAddSongInput) DOM.libraryAddSongInput.focus();
            });
        }

        // Library Picker Modal events
        if (DOM.pickerClose && DOM.pickerModal) {
            DOM.pickerClose.addEventListener('click', () => {
                DOM.pickerModal.setAttribute('hidden', '');
            });
            DOM.pickerModal.addEventListener('click', (e) => {
                if (e.target === DOM.pickerModal) {
                    DOM.pickerModal.setAttribute('hidden', '');
                }
            });
        }
        if (DOM.pickerNewForm && DOM.pickerModal) {
            DOM.pickerNewForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const name = DOM.pickerNewInput ? DOM.pickerNewInput.value.trim() : '';
                if (!name) {
                    showToast('Enter a library name');
                    return;
                }
                const created = createCustomPlaylist(name);
                if (created && STATE.pickerTrack) {
                    addTrackToCustomPlaylist(STATE.pickerTrack, created.id);
                }
                if (DOM.pickerNewInput) DOM.pickerNewInput.value = '';
                DOM.pickerModal.setAttribute('hidden', '');
            });
        }

        // Mode Toggle Button (Ad-Free No-Cookie vs Standard YouTube Embed)
        if (DOM.modeBtn) {
            DOM.modeBtn.addEventListener('click', () => {
                STATE.mode = STATE.mode === 'official' ? 'adfree' : 'official';
                saveState();
                syncModeButtonUI();
                if (STATE.activeTrack) {
                    playTrack(STATE.activeTrack);
                }
                showToast(STATE.mode === 'adfree'
                    ? 'Switched to Ad-Free Mode 🛡️'
                    : 'Switched to Standard Embed Mode 📺');
            });
        }

        // Tab Switching
        DOM.tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.tab;
                STATE.activeTab = target;

                DOM.tabs.forEach(t => t.classList.toggle('active', t === tab));
                DOM.tabPanels.forEach(p => p.classList.toggle('active', p.id === `tab-${target}`));
                try { tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); } catch (e) {}
            });
        });

        // Search Form & Live Filtering
        const syncSearchButtonState = () => {
            if (!DOM.searchBtn) return;
            const term = STATE.searchTerm;
            if (!term) {
                DOM.searchBtn.innerHTML = '🔍';
                DOM.searchBtn.classList.remove('is-yt-prompt');
                DOM.searchBtn.title = 'Search saved songs or search on YouTube';
                return;
            }
            const hasLocalMatch = getAllSongsList().some(s => matchesSearch(s, term));
            if (!hasLocalMatch) {
                DOM.searchBtn.innerHTML = '▶ <span>Search in YouTube</span>';
                DOM.searchBtn.classList.add('is-yt-prompt');
                DOM.searchBtn.title = `Search "${term}" in YouTube`;
            } else {
                DOM.searchBtn.innerHTML = '🔍';
                DOM.searchBtn.classList.remove('is-yt-prompt');
                DOM.searchBtn.title = 'Search saved songs or search on YouTube';
            }
        };
        window._syncSearchButtonState = syncSearchButtonState;

        if (DOM.searchInput) {
            DOM.searchInput.addEventListener('input', (e) => {
                STATE.searchTerm = e.target.value.trim();
                if (DOM.searchClear) {
                    if (STATE.searchTerm) {
                        DOM.searchClear.removeAttribute('hidden');
                    } else {
                        DOM.searchClear.setAttribute('hidden', '');
                    }
                }
                // Also allow searching library names directly
                if (STATE.searchTerm) {
                    const matchedLib = STATE.customPlaylists.find(
                        l => l.name.toLowerCase() === STATE.searchTerm.toLowerCase()
                    );
                    if (matchedLib) {
                        STATE.activeLibraryId = matchedLib.id;
                    }
                }
                renderAll();
            });
        }

        if (DOM.searchClear && DOM.searchInput) {
            DOM.searchClear.addEventListener('click', () => {
                DOM.searchInput.value = '';
                STATE.searchTerm = '';
                DOM.searchClear.setAttribute('hidden', '');
                renderAll();
                DOM.searchInput.focus();
            });
        }

        if (DOM.searchForm) {
            DOM.searchForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const term = DOM.searchInput ? DOM.searchInput.value.trim() : '';
                if (!term) {
                    showToast('Type a song title, library name, or YouTube query');
                    return;
                }
                // If user pasted a YouTube link into search, add & play it directly
                const extractedIds = extractAllVideoIds(term);
                if (extractedIds.length > 0 && (term.includes('youtu') || extractedIds[0] === term)) {
                    addSongsToLibrary(term, STATE.activeLibraryId, true);
                    DOM.searchInput.value = '';
                    STATE.searchTerm = '';
                    STATE.liveSearchResults = null;
                    if (DOM.searchClear) DOM.searchClear.setAttribute('hidden', '');
                    renderAll();
                    return;
                }
                STATE.searchTerm = term;
                if (SONORA_YT_API_BASE) {
                    STATE.liveSearchResults = { query: term, items: [], loading: true };
                    renderAll();
                    const liveItems = await fetchLiveYouTubeSearch(term);
                    STATE.liveSearchResults = { query: term, items: liveItems, loading: false };
                    renderAll();
                    if (liveItems.length > 0) return;
                }
                // Fallback if no live results
                const allSongs = [...STATE.items];
                STATE.customPlaylists.forEach(p => (p.videos || []).forEach(v => {
                    if (!allSongs.some(s => s.videoId === v.videoId)) allSongs.push(v);
                }));
                const matches = allSongs.filter(s => matchesSearch(s, term));
                if (matches.length > 0) {
                    renderAll();
                    showToast(`Found ${matches.length} saved song${matches.length === 1 ? '' : 's'} matching "${term}"`);
                } else {
                    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(term)}`, '_blank', 'noopener,noreferrer');
                    showToast(`Searching YouTube for "${term}" ↗`);
                }
            });
        }

        // Skip button (Next in Queue)
        if (DOM.skipBtn) {
            DOM.skipBtn.addEventListener('click', () => {
                playNext();
            });
        }

        // Reload player button
        if (DOM.reloadBtn) {
            DOM.reloadBtn.addEventListener('click', () => {
                if (STATE.activeTrack) {
                    playTrack(STATE.activeTrack);
                    showToast('Reloaded player 🔄');
                }
            });
        }

        const fsSidePrevBtn = document.getElementById('fs-side-prev-btn');
        const fsSideNextBtn = document.getElementById('fs-side-next-btn');
        const fsSideTransport = document.getElementById('fs-side-transport');
        const mobilePlayerExitBtn = document.getElementById('mobile-player-exit-btn');
        const playerFsCornerBtn = document.getElementById('player-fs-corner-btn');
        const pcMouseWakeSensor = document.getElementById('pc-mouse-wake-sensor');
        let fsIdleTimer = null;
        let isHoveringPlayerCtrl = false;

        const FS_ENTER_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
        const FS_EXIT_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

        const syncMobileExitBtnMeta = () => {
            const isFs = STATE.isFullscreen ||
                         Boolean(document.fullscreenElement || document.webkitFullscreenElement) ||
                         Boolean(DOM.playerContainer && DOM.playerContainer.classList.contains('is-fullscreen'));
            if (mobilePlayerExitBtn) {
                const label = isFs ? 'Exit Fullscreen' : 'Exit Player';
                mobilePlayerExitBtn.title = label;
                mobilePlayerExitBtn.setAttribute('aria-label', label);
            }
            if (playerFsCornerBtn) {
                const nextState = isFs ? '1' : '0';
                if (playerFsCornerBtn.dataset.fsState !== nextState) {
                    playerFsCornerBtn.dataset.fsState = nextState;
                    playerFsCornerBtn.innerHTML = isFs ? FS_EXIT_SVG : FS_ENTER_SVG;
                }
                playerFsCornerBtn.title = isFs ? 'Exit Fullscreen' : 'Fullscreen';
                playerFsCornerBtn.setAttribute('aria-label', isFs ? 'Exit Fullscreen' : 'Enter Fullscreen');
            }
        };

        const wakeFsControls = (keepOpen = false) => {
            if (!DOM.playerContainer) return;
            if (fsSideTransport) fsSideTransport.classList.remove('is-idle');
            DOM.playerContainer.classList.add('is-controls-visible');
            syncMobileExitBtnMeta();
            clearTimeout(fsIdleTimer);
            if (!keepOpen && !isHoveringPlayerCtrl && !DOM.playerContainer.classList.contains('is-paused')) {
                fsIdleTimer = setTimeout(() => {
                    if (isHoveringPlayerCtrl) return;
                    if (DOM.playerContainer && DOM.playerContainer.classList.contains('is-paused')) return;
                    if (fsSideTransport) fsSideTransport.classList.add('is-idle');
                    if (DOM.playerContainer) DOM.playerContainer.classList.remove('is-controls-visible');
                }, 2500);
            }
        };
        window._wakeSonoraFsControls = wakeFsControls;

        // Universal Fullscreen (works on Desktop, Android, iPad, and iPhone iOS Safari/Chrome)
        const enterFullscreen = () => {
            if (!DOM.playerContainer) return;
            if (!document.getElementById('sonora-active-iframe')) {
                if (STATE.activeTrack) {
                    playTrack(STATE.activeTrack);
                } else if (STATE.items.length > 0) {
                    playTrack(STATE.items[0]);
                } else {
                    showToast('Add or select a song first to play in full screen');
                    return;
                }
            }
            STATE.isFullscreen = true;
            document.body.classList.add('sonora-fs-active');
            DOM.playerContainer.classList.add('is-fullscreen', 'has-video');
            if (DOM.fullscreenBtn) DOM.fullscreenBtn.classList.add('active');
            syncMobileExitBtnMeta();
            wakeFsControls();
            try { DOM.playerContainer.focus({ preventScroll: true }); } catch {}

            // Request native browser fullscreen where supported (Desktop / Android / iPad)
            const reqFs = DOM.playerContainer.requestFullscreen ||
                          DOM.playerContainer.webkitRequestFullscreen ||
                          DOM.playerContainer.msRequestFullscreen;
            if (reqFs) {
                Promise.resolve(reqFs.call(DOM.playerContainer)).then(() => {
                    if (screen.orientation && screen.orientation.lock) {
                        screen.orientation.lock('landscape').catch(() => {});
                    }
                    try { DOM.playerContainer.focus({ preventScroll: true }); } catch {}
                    wakeFsControls();
                }).catch(() => {});
            }
        };

        const exitFullscreen = () => {
            if (!DOM.playerContainer) return;
            STATE.isFullscreen = false;
            document.body.classList.remove('sonora-fs-active');
            DOM.playerContainer.classList.remove('is-fullscreen');
            if (DOM.fullscreenBtn) DOM.fullscreenBtn.classList.remove('active');
            syncMobileExitBtnMeta();

            const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
            if (fsEl) {
                const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
                if (exitFs) Promise.resolve(exitFs.call(document)).catch(() => {});
            }
            if (screen.orientation && screen.orientation.unlock) {
                try { screen.orientation.unlock(); } catch {}
            }
            wakeFsControls();
        };

        const toggleFullscreen = () => {
            const isActive = STATE.isFullscreen ||
                             Boolean(document.fullscreenElement || document.webkitFullscreenElement) ||
                             (DOM.playerContainer && DOM.playerContainer.classList.contains('is-fullscreen'));
            if (isActive) {
                exitFullscreen();
            } else {
                enterFullscreen();
            }
        };

        if (DOM.fullscreenBtn) {
            DOM.fullscreenBtn.addEventListener('click', toggleFullscreen);
        }
        if (playerFsCornerBtn) {
            playerFsCornerBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFullscreen();
            });
        }
        if (DOM.fsExitBtn) {
            DOM.fsExitBtn.addEventListener('click', exitFullscreen);
        }
        if (DOM.fsNextBtn) {
            DOM.fsNextBtn.addEventListener('click', () => playNext());
        }
        if (mobilePlayerExitBtn) {
            mobilePlayerExitBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const isFsActive = STATE.isFullscreen ||
                                   Boolean(document.fullscreenElement || document.webkitFullscreenElement) ||
                                   (DOM.playerContainer && DOM.playerContainer.classList.contains('is-fullscreen'));
                if (isFsActive) {
                    exitFullscreen();
                } else if (typeof window._sonoraExitWatchMode === 'function') {
                    window._sonoraExitWatchMode();
                }
            });
        }
        const toggleActivePlayPause = () => {
            if (!document.getElementById('sonora-active-iframe')) return;
            if (STATE.isPlaying) {
                sendIframeCommand('pauseVideo');
                STATE.isPlaying = false;
                if (DOM.playerContainer) DOM.playerContainer.classList.add('is-paused');
                if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                    saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
                }
                wakeFsControls(true);
            } else {
                sendIframeCommand('playVideo');
                STATE.isPlaying = true;
                if (DOM.playerContainer) DOM.playerContainer.classList.remove('is-paused');
                wakeFsControls(false);
            }
            syncAudioDeckUI();
        };

        if (pcMouseWakeSensor) {
            pcMouseWakeSensor.addEventListener('pointermove', (e) => {
                if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
                    wakeFsControls();
                }
            }, { passive: true });
            pcMouseWakeSensor.addEventListener('wheel', () => {
                wakeFsControls();
            }, { passive: true });
            pcMouseWakeSensor.addEventListener('pointerdown', (e) => {
                if (e.pointerType === 'mouse') {
                    wakeFsControls();
                    toggleActivePlayPause();
                }
            }, { passive: true });
        }

        [fsSidePrevBtn, fsSideNextBtn, playerFsCornerBtn, mobilePlayerExitBtn].filter(Boolean).forEach(ctrlBtn => {
            ctrlBtn.addEventListener('mouseenter', () => {
                isHoveringPlayerCtrl = true;
                wakeFsControls(true);
            });
            ctrlBtn.addEventListener('mouseleave', () => {
                isHoveringPlayerCtrl = false;
                wakeFsControls(false);
            });
        });

        if (fsSidePrevBtn) {
            fsSidePrevBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                wakeFsControls();
                playPrevious();
                if (STATE.isFullscreen && DOM.playerContainer) {
                    try { DOM.playerContainer.focus({ preventScroll: true }); } catch {}
                }
            });
        }
        if (fsSideNextBtn) {
            fsSideNextBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                wakeFsControls();
                playNext();
                if (STATE.isFullscreen && DOM.playerContainer) {
                    try { DOM.playerContainer.focus({ preventScroll: true }); } catch {}
                }
            });
        }
        if (DOM.playerContainer) {
            DOM.playerContainer.addEventListener('touchstart', () => wakeFsControls(), { passive: true });
            DOM.playerContainer.addEventListener('pointerdown', () => wakeFsControls(), { passive: true });
            DOM.playerContainer.addEventListener('mousemove', () => wakeFsControls(), { passive: true });
            DOM.playerContainer.addEventListener('mouseleave', () => {
                if (STATE.isPlaying) {
                    clearTimeout(fsIdleTimer);
                    if (fsSideTransport) fsSideTransport.classList.add('is-idle');
                    DOM.playerContainer.classList.remove('is-controls-visible');
                }
            });
        }
        // On mobile Watch Mode, touching anywhere on the player/now-playing bar briefly shows the top-left exit cross
        const ytmPlayerWrapTouch = document.getElementById('ytm-player-wrap');
        if (ytmPlayerWrapTouch) {
            ytmPlayerWrapTouch.addEventListener('touchstart', () => wakeFsControls(), { passive: true });
            ytmPlayerWrapTouch.addEventListener('pointerdown', () => wakeFsControls(), { passive: true });
            ytmPlayerWrapTouch.addEventListener('mouseleave', () => {
                if (STATE.isPlaying && DOM.playerContainer && !isHoveringPlayerCtrl) {
                    clearTimeout(fsIdleTimer);
                    DOM.playerContainer.classList.remove('is-controls-visible');
                }
            });
        }
        // Fallback: if user taps/clicks directly inside the cross-origin YouTube iframe, wake exit cross & re-arm blur
        window.addEventListener('blur', () => {
            setTimeout(() => {
                const activeFrame = document.getElementById('sonora-active-iframe');
                if (activeFrame && document.activeElement === activeFrame) {
                    wakeFsControls();
                    // On mobile/touch, re-arm blur after brief delay so subsequent video taps also wake the exit cross
                    if (window.innerWidth <= 900) {
                        setTimeout(() => {
                            try {
                                if (document.activeElement === activeFrame) {
                                    window.focus();
                                }
                            } catch {}
                        }, 250);
                    }
                }
            }, 0);
        });
        if (DOM.fsReloadBtn) {
            DOM.fsReloadBtn.addEventListener('click', () => {
                if (STATE.activeTrack) {
                    playTrack(STATE.activeTrack);
                    showToast('Reloaded player 🔄');
                }
            });
        }

        const syncNativeFullscreenExit = () => {
            const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
            if (!fsEl && STATE.isFullscreen) {
                STATE.isFullscreen = false;
                document.body.classList.remove('sonora-fs-active');
                if (DOM.playerContainer) DOM.playerContainer.classList.remove('is-fullscreen');
                if (DOM.fullscreenBtn) DOM.fullscreenBtn.classList.remove('active');
                syncMobileExitBtnMeta();
                wakeFsControls();
            }
        };
        document.addEventListener('fullscreenchange', syncNativeFullscreenExit);
        document.addEventListener('webkitfullscreenchange', syncNativeFullscreenExit);
        const seekActiveVideoBy = (deltaSec) => {
            if (!document.getElementById('sonora-active-iframe')) return;
            const cur = Number(STATE.lastPosition) || 0;
            const dur = Number(STATE.lastDuration) || 0;
            const target = dur > 0
                ? Math.max(0, Math.min(dur, cur + deltaSec))
                : Math.max(0, cur + deltaSec);
            STATE.lastPosition = target;
            sendIframeCommand('seekTo', [Math.floor(target), true]);
            syncAudioSeekUI();
            if (STATE.activeVideoId && target >= 2) {
                saveVideoProgress(STATE.activeVideoId, target, STATE.lastDuration, false);
            }
        };

        window.addEventListener('keydown', (e) => {
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
                return;
            }
            const ytmShellEl = document.getElementById('ytm-shell');
            if (ytmShellEl && ytmShellEl.classList.contains('is-shorts-mode')) {
                return;
            }
            const isFsNow = STATE.isFullscreen ||
                            Boolean(document.fullscreenElement || document.webkitFullscreenElement) ||
                            Boolean(DOM.playerContainer && DOM.playerContainer.classList.contains('is-fullscreen'));

            if (e.key === 'Escape' && isFsNow) {
                e.preventDefault();
                exitFullscreen();
                return;
            }

            const hasActivePlayer = Boolean(document.getElementById('sonora-active-iframe') && STATE.activeVideoId);
            if (!hasActivePlayer) return;

            const inWatchOrFs = isFsNow || Boolean(ytmShellEl && ytmShellEl.classList.contains('is-watch-mode'));
            if (!inWatchOrFs) return;

            if (e.code === 'Space' || e.key === ' ') {
                e.preventDefault();
                toggleActivePlayPause();
                return;
            }
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                seekActiveVideoBy(10);
                return;
            }
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seekActiveVideoBy(-10);
            }
        });

        // Keep background audio & MediaSession alive when switching tabs or locking screen (never auto-pause)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && STATE.isPlaying) {
                STATE.lastBackgroundAt = Date.now();
                if (STATE.bgAudio && STATE.bgAudio.paused) {
                    STATE.bgAudio.play().catch(() => {});
                }
                if ('mediaSession' in navigator) {
                    navigator.mediaSession.playbackState = 'playing';
                }
            }
        });

        // Share Direct Sonora Song Link (?v=VIDEO_ID)
        const copyTextFallback = async (text) => {
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(text);
                    return true;
                }
            } catch {}
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                ta.setSelectionRange(0, text.length);
                const ok = document.execCommand('copy');
                document.body.removeChild(ta);
                if (ok) return true;
            } catch {}
            return false;
        };

        const shareSonoraTrack = async (targetTrack) => {
            const track = targetTrack || STATE.activeTrack;
            const vid = (track && track.videoId) || STATE.activeVideoId;
            if (!vid) {
                showToast('Play a video first to share its link');
                return;
            }
            const basePath = window.location.pathname.endsWith('sonora.html') ? '/sonora.html' : '/sonora';
            const shareUrl = `${window.location.origin}${basePath}?v=${encodeURIComponent(vid)}`;
            const title = (track && track.title) ? track.title : 'Sonora Video';
            const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 900;

            if (isMobile && navigator.share) {
                try {
                    await navigator.share({
                        title: `${title} — Sonora`,
                        text: `Watch "${title}" ad-free on Sonora`,
                        url: shareUrl
                    });
                    return;
                } catch (err) {
                    if (err && err.name === 'AbortError') return;
                }
            }

            const copied = await copyTextFallback(shareUrl);
            if (copied) {
                showToast('Sonora link copied to clipboard!');
            } else {
                window.prompt('Copy Sonora link:', shareUrl);
            }
        };

        const shareActiveTrack = () => shareSonoraTrack(STATE.activeTrack);
        if (DOM.shareTrackBtn) DOM.shareTrackBtn.addEventListener('click', shareActiveTrack);
        if (DOM.audioShareBtn) DOM.audioShareBtn.addEventListener('click', shareActiveTrack);

        // Mobile-only YouTube "Premium" App UI Controller
        (function initYouTubeMobileUI() {
            const triggerBtn = document.getElementById('yt-premium-toggle-btn');
            const shell = document.getElementById('ytm-shell');
            const exitBtn = document.getElementById('ytm-exit-btn');
            const exitBrandBtn = document.getElementById('ytm-exit-brand-btn');
            const playerWrap = document.getElementById('ytm-player-wrap');
            const playerSlot = document.getElementById('ytm-player-slot');
            const feedEl = document.getElementById('ytm-feed');
            const libChipsEl = document.getElementById('ytm-lib-chips');
            const topTabsEl = document.getElementById('ytm-top-tabs');
            const bottomNavEl = document.getElementById('ytm-bottom-nav');
            const drawer = document.getElementById('ytm-drawer');
            const drawerForm = document.getElementById('ytm-drawer-form');
            const drawerInput = document.getElementById('ytm-drawer-input');
            const drawerSubmit = document.getElementById('ytm-drawer-submit');
            const drawerClose = document.getElementById('ytm-drawer-close');
            const searchToggleBtn = document.getElementById('ytm-search-toggle-btn');
            const pasteToggleBtn = document.getElementById('ytm-paste-toggle-btn');
            const npTitle = document.getElementById('ytm-np-title');
            const npSub = document.getElementById('ytm-np-sub');
            const npFollowBtn = document.getElementById('ytm-np-follow');
            const npLikeBtn = document.getElementById('ytm-np-like');
            const npSaveBtn = document.getElementById('ytm-np-save');
            const npQueueBtn = document.getElementById('ytm-np-queue');
            const npShareBtn = document.getElementById('ytm-np-share');
            const npPrevBtn = document.getElementById('ytm-np-prev');
            const npNextBtn = document.getElementById('ytm-np-next');
            const npFullBtn = document.getElementById('ytm-np-full');
            const libSideOverlay = document.getElementById('ytm-lib-side-overlay');
            const libSideBackdrop = document.getElementById('ytm-lib-side-backdrop');
            const libSideClose = document.getElementById('ytm-lib-side-close');
            const libSideList = document.getElementById('ytm-lib-side-list');
            const libSideCount = document.getElementById('ytm-lib-side-count');

            const getActiveOrResumedTrack = () => {
                if (STATE.activeTrack && STATE.activeTrack.videoId) return STATE.activeTrack;
                if (STATE.activeVideoId) {
                    return {
                        id: `yt-${STATE.activeVideoId}`,
                        videoId: STATE.activeVideoId,
                        title: (npTitle && npTitle.textContent) || `YouTube Video · ${STATE.activeVideoId}`,
                        category: 'YouTube',
                        thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(STATE.activeVideoId)}/hqdefault.jpg`
                    };
                }
                return null;
            };

            const toggleSaveTrack = (track) => {
                if (!track || !track.videoId) {
                    showToast('Select or play a video first');
                    return;
                }
                const idx = STATE.items.findIndex(i => i.videoId === track.videoId);
                if (idx > -1) {
                    STATE.items.splice(idx, 1);
                    showToast('Removed from Saved');
                } else {
                    STATE.items.unshift(track);
                    if (window.SonoraKeywordStore) window.SonoraKeywordStore.addInterestFromVideo(track, 'watchLater');
                    showToast('Saved to library 🔖');
                }
                saveState();
                renderAll();
            };

            if (!triggerBtn || !shell || !feedEl) return;

            let isYtmActive = false;
            let currentSection = 'home'; // 'home' | 'music' | 'queue' | 'history' | 'more' | 'liked' | 'saved' | 'library'
            let ytmSearchQuery = '';
            let drawerMode = 'search'; // 'search' | 'add'
            const YTM_TRENDING_TTL_MS = 60 * 60 * 1000;
            const YTM_RECENT_KEY = 'sonora_ytm_recent_searches';
            const YTM_FORYOU_CACHE_KEY = 'sonora_ytm_foryou_cache';
            const YTM_FOLLOWED_KEY = 'sonora_ytm_followed_channels';
            const YTM_HIDDEN_KEY = 'sonora_ytm_hidden_videos';
            const YTM_HOME_TOPICS = [
                'All', 'Music', 'Movies', 'Sports', 'News', 'AI & Tech', 'Education',
                'World News', 'Stock Market', 'Business', 'Fitness', 'Health', 'Yoga', 'Ayurveda'
            ];
            let ytmHomeTopic = 'All';
            let ytmHomeScrollObserver = null;
            let isWatchMode = false;
            let ytmWatchNextActive = false;
            const ytmWatchNextState = { videoId: '', title: '', channel: '', seriesInfo: null, items: [], loading: false, loadingMore: false, page: 1, hasMore: false, usedSeeds: [] };
            const ytmTrendingState = { items: [], loading: false, fetchedAt: 0, region: '' };
            const ytmForYouState = { key: '', keywords: [], items: [], loading: false, fetchedAt: 0 };
            const ytmFollowedSubsState = { key: '', items: [], loading: false, loadingMore: false, page: 1, hasMore: false, fetchedAt: 0 };
            const ytmCategoryFeeds = {};

            const getRecentSearches = () => {
                if (window.SonoraKeywordStore) {
                    return window.SonoraKeywordStore.getSearchKeywords().map(x => x.keyword);
                }
                try {
                    const arr = JSON.parse(localStorage.getItem(YTM_RECENT_KEY) || '[]');
                    return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()) : [];
                } catch {
                    return [];
                }
            };

            const interleaveKeywordBuckets = (buckets, seenIds = new Set()) => {
                const out = [];
                const valid = (Array.isArray(buckets) ? buckets : []).filter(b => b && Array.isArray(b.items) && b.items.length);
                const maxLen = Math.max(0, ...valid.map(b => b.items.length));
                for (let i = 0; i < maxLen; i++) {
                    for (let bIdx = 0; bIdx < valid.length; bIdx++) {
                        const v = valid[bIdx].items[i];
                        if (v && v.videoId && !seenIds.has(v.videoId)) {
                            seenIds.add(v.videoId);
                            out.push(v);
                        }
                    }
                }
                return out;
            };

            const ytmPersonalHomeState = {
                key: '',
                items: [],
                loading: false,
                fetchedAt: 0
            };

            const loadYtmPersonalizedHome = async (force = false) => {
                if (!SONORA_YT_API_BASE || !window.SonoraKeywordStore) return;
                const personalKws = window.SonoraKeywordStore.getPersonalKeywords({ maxSearch: 10, maxInterest: 10 });
                if (!personalKws.length) {
                    ytmPersonalHomeState.key = '';
                    ytmPersonalHomeState.items = [];
                    ytmPersonalHomeState.loading = false;
                    ytmPersonalHomeState.fetchedAt = 0;
                    return;
                }
                const key = personalKws.map(k => k.keyword).join('|');
                const ttl = window.SonoraKeywordStore.DEFAULT_CACHE_TTL_MS;
                if (!force && ytmPersonalHomeState.key === key && ytmPersonalHomeState.items.length && (Date.now() - ytmPersonalHomeState.fetchedAt) < ttl) {
                    return;
                }
                if (ytmPersonalHomeState.loading && ytmPersonalHomeState.key === key) return;

                ytmPersonalHomeState.key = key;
                ytmPersonalHomeState.loading = true;
                const buckets = personalKws.map(k => ({ keyword: k.keyword, source: k.source, items: [] }));
                const uncachedIndices = [];

                personalKws.forEach((k, idx) => {
                    const cached = !force ? window.SonoraKeywordStore.getCachedKeywordItems('home_kw', k.keyword, ttl) : null;
                    if (cached && cached.length) {
                        buckets[idx].items = cached;
                    } else {
                        uncachedIndices.push(idx);
                    }
                });

                const paintPartial = () => {
                    if (ytmPersonalHomeState.key !== key) return;
                    ytmPersonalHomeState.items = interleaveKeywordBuckets(buckets);
                    if (isYtmActive && currentSection === 'home' && ytmHomeTopic === 'All' && !ytmSearchQuery && !ytmShortsState.active) {
                        const prevScroll = feedEl ? feedEl.scrollTop : 0;
                        renderYtmView();
                        if (feedEl && prevScroll > 0) feedEl.scrollTop = prevScroll;
                    }
                };

                // Immediately paint any cached personal keyword videos
                if (buckets.some(b => b.items.length)) {
                    paintPartial();
                }

                if (uncachedIndices.length) {
                    let settledCount = 0;
                    await Promise.allSettled(uncachedIndices.map(async (idx) => {
                        const kwObj = personalKws[idx];
                        try {
                            const raw = await fetchLiveYouTubeSearch(kwObj.keyword, 1, 'date', 'videos');
                            const trimmed = (raw || [])
                                .filter(v => v && v.videoId && !v.isPlaylist)
                                .slice(0, 6)
                                .map(v => ({
                                    ...v,
                                    category: kwObj.keyword,
                                    _personalKeyword: kwObj.keyword
                                }));
                            if (trimmed.length) {
                                buckets[idx].items = trimmed;
                                window.SonoraKeywordStore.setCachedKeywordItems('home_kw', kwObj.keyword, trimmed);
                            }
                        } catch {}
                        settledCount += 1;
                        if (settledCount === 2 || settledCount === 5 || settledCount === uncachedIndices.length) {
                            paintPartial();
                        }
                    }));
                }

                if (ytmPersonalHomeState.key === key) {
                    ytmPersonalHomeState.loading = false;
                    ytmPersonalHomeState.fetchedAt = Date.now();
                    ytmPersonalHomeState.items = interleaveKeywordBuckets(buckets);
                    if (isYtmActive && currentSection === 'home' && ytmHomeTopic === 'All' && !ytmSearchQuery && !ytmShortsState.active) {
                        const prevScroll = feedEl ? feedEl.scrollTop : 0;
                        renderYtmView();
                        if (feedEl && prevScroll > 0) feedEl.scrollTop = prevScroll;
                    }
                }
            };

            // Feature 2: Combine recent search keywords + recently watched channels/titles from STATE.history
            const getForYouSeeds = () => {
                const generic = new Set(['youtube', 'sonora', 'trending', 'for you', 'liked', 'music', 'movies', 'sports', 'news', 'home', 'subs', 'live', 'podcast', 'sonora library']);
                const seeds = [];
                const seen = new Set();
                const pushSeed = (raw) => {
                    const clean = String(raw || '').trim();
                    if (!clean || clean.length < 2) return;
                    const low = clean.toLowerCase();
                    if (generic.has(low) || seen.has(low)) return;
                    seen.add(low);
                    seeds.push(clean);
                };
                // Prioritize latest search & interest keywords first
                if (window.SonoraKeywordStore) {
                    window.SonoraKeywordStore.getPersonalKeywords({ maxSearch: 2, maxInterest: 2 }).forEach(k => pushSeed(k.keyword));
                } else {
                    getRecentSearches().slice(0, 2).forEach(pushSeed);
                }
                // Supplement with recently watched channels/artists from STATE.history
                (STATE.history || []).slice(0, 8).forEach(h => {
                    if (seeds.length >= 3) return;
                    if (h && h.channel && !generic.has(String(h.channel).toLowerCase())) {
                        pushSeed(h.channel);
                    } else if (h && h.title) {
                        const shortTitle = String(h.title).split(/[|\-–—(]/)[0].trim();
                        if (shortTitle.length >= 3 && shortTitle.length <= 36) pushSeed(shortTitle);
                    }
                });
                // If still < 3, fill from remaining search keywords
                getRecentSearches().forEach(k => { if (seeds.length < 3) pushSeed(k); });
                return seeds.slice(0, 3);
            };

            // Feature 3: Real Channel Subscribe / Follow (saved in localStorage)
            const getFollowedChannels = () => {
                try {
                    const arr = JSON.parse(localStorage.getItem(YTM_FOLLOWED_KEY) || '[]');
                    return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()) : [];
                } catch {
                    return [];
                }
            };

            const getTrackChannelName = (track) => {
                if (!track) return '';
                const ch = String(track.channel || '').trim();
                if (ch && ch.toLowerCase() !== 'youtube') return ch;
                const cat = String(track.category || '').trim();
                if (cat && !['youtube', 'sonora', 'liked', 'trending', 'for you', 'home', 'subs'].includes(cat.toLowerCase())) return cat;
                return '';
            };

            const isChannelFollowed = (channelName) => {
                const clean = String(channelName || '').trim().toLowerCase();
                if (!clean) return false;
                return getFollowedChannels().some(c => c.toLowerCase() === clean);
            };

            const toggleFollowChannel = (channelName) => {
                const clean = String(channelName || '').trim();
                if (!clean) {
                    showToast('Channel name not available');
                    return;
                }
                const current = getFollowedChannels();
                const exists = current.some(c => c.toLowerCase() === clean.toLowerCase());
                const next = exists
                    ? current.filter(c => c.toLowerCase() !== clean.toLowerCase())
                    : [clean, ...current].slice(0, 20);
                try { localStorage.setItem(YTM_FOLLOWED_KEY, JSON.stringify(next)); } catch {}
                ytmFollowedSubsState.fetchedAt = 0; // refresh Subs next view
                showToast(exists ? `Unfollowed ${clean}` : `Following ${clean} ✓`);
                updateNowPlayingBar();
                renderYtmView();
            };

            const loadYtmFollowedSubsFeed = async (force = false, page = 1) => {
                const isMore = page > 1;
                if (!SONORA_YT_API_BASE || (isMore ? ytmFollowedSubsState.loadingMore : ytmFollowedSubsState.loading)) return;
                const followed = getFollowedChannels();
                if (!followed.length) {
                    ytmFollowedSubsState.key = '';
                    ytmFollowedSubsState.items = [];
                    ytmFollowedSubsState.hasMore = false;
                    return;
                }
                const key = followed.map(c => c.toLowerCase()).join('|');
                if (!isMore && !force && ytmFollowedSubsState.key === key && ytmFollowedSubsState.items.length && (Date.now() - ytmFollowedSubsState.fetchedAt) < YTM_TRENDING_TTL_MS) {
                    return;
                }
                if (isMore) ytmFollowedSubsState.loadingMore = true;
                else ytmFollowedSubsState.loading = true;
                ytmFollowedSubsState.key = key;
                if (isYtmActive && currentSection === 'subs' && !ytmSearchQuery) renderYtmView();
                const topCh = followed.slice(0, 5);
                const lists = await Promise.all(topCh.map(ch => fetchLiveYouTubeSearch(ch, page, page === 1 ? 'date' : '')));
                const seen = new Set(isMore ? (ytmFollowedSubsState.items || []).map(x => x && x.videoId) : []);
                const added = [];
                const maxLen = Math.max(0, ...lists.map(l => (l || []).length));
                for (let i = 0; i < maxLen && added.length < 24; i++) {
                    for (let idx = 0; idx < lists.length && added.length < 24; idx++) {
                        const v = lists[idx] && lists[idx][i];
                        if (v && v.videoId && !seen.has(v.videoId)) {
                            seen.add(v.videoId);
                            added.push({ ...v, category: topCh[idx] });
                        }
                    }
                }
                if (isMore) {
                    ytmFollowedSubsState.loadingMore = false;
                    ytmFollowedSubsState.items = [...(ytmFollowedSubsState.items || []), ...added];
                } else {
                    ytmFollowedSubsState.loading = false;
                    ytmFollowedSubsState.fetchedAt = Date.now();
                    ytmFollowedSubsState.items = added;
                }
                ytmFollowedSubsState.page = page;
                ytmFollowedSubsState.hasMore = page < 4 && added.length > 0;
                if (isYtmActive && currentSection === 'subs' && !ytmSearchQuery) renderYtmView();
            };

            // Feature 4: Time-of-Day Smart Home Ordering
            const getTimeOfDayMeta = () => {
                const hr = new Date().getHours();
                if (hr >= 6 && hr < 11) {
                    return {
                        label: '🌅 Morning Mix',
                        priority: ['News', 'Yoga', 'Ayurveda', 'Health', 'Stock Market', 'World News', 'Music']
                    };
                }
                if (hr >= 11 && hr < 18) {
                    return {
                        label: '☀️ Daytime Mix',
                        priority: ['AI & Tech', 'Business', 'Education', 'Sports', 'World News', 'Stock Market', 'News']
                    };
                }
                return {
                    label: '🌙 Evening Mix',
                    priority: ['Music', 'Movies', 'Sports', 'Fitness', 'AI & Tech', 'News', 'Health']
                };
            };

            const applyTimeOfDayOrder = (tracks) => {
                if (!Array.isArray(tracks) || tracks.length <= 1) return tracks || [];
                const { priority } = getTimeOfDayMeta();
                const prioSet = new Set(priority);
                const prioritized = [];
                const rest = [];
                tracks.forEach(t => {
                    if (t && prioSet.has(t.category)) prioritized.push(t);
                    else rest.push(t);
                });
                // Sort prioritized lightly by bucket order while preserving round-robin variety
                const buckets = new Map();
                priority.forEach(p => buckets.set(p, []));
                prioritized.forEach(t => {
                    const b = buckets.get(t.category);
                    if (b) b.push(t);
                });
                const interleaved = [];
                const maxB = Math.max(0, ...Array.from(buckets.values()).map(b => b.length));
                for (let i = 0; i < maxB; i++) {
                    for (const p of priority) {
                        const b = buckets.get(p);
                        if (b && b[i]) interleaved.push(b[i]);
                    }
                }
                return [...interleaved, ...rest];
            };

            // Feature 5: "Not Interested" / Hide videos
            const getHiddenVideos = () => {
                try {
                    const arr = JSON.parse(localStorage.getItem(YTM_HIDDEN_KEY) || '[]');
                    return new Set(Array.isArray(arr) ? arr : []);
                } catch {
                    return new Set();
                }
            };

            const unhideVideoId = (videoId) => {
                if (!videoId) return;
                const set = getHiddenVideos();
                set.delete(videoId);
                try { localStorage.setItem(YTM_HIDDEN_KEY, JSON.stringify(Array.from(set))); } catch {}
                showToast('Video restored to feed');
                renderYtmView();
            };

            const hideVideoId = (videoId) => {
                if (!videoId) return;
                const set = getHiddenVideos();
                set.add(videoId);
                const trimmed = Array.from(set).slice(-200);
                try { localStorage.setItem(YTM_HIDDEN_KEY, JSON.stringify(trimmed)); } catch {}
                showToast('Video hidden from feed', {
                    actionLabel: 'Undo',
                    onAction: () => unhideVideoId(videoId),
                    duration: 5500
                });
                renderYtmView();
            };

            const detectSeriesInfo = (title) => {
                const raw = String(title || '').trim();
                if (!raw) return null;
                const re = /\b(part|pt\.?|episode|ep\.?|chapter|ch\.?|lecture|lec\.?|day|session|class|vol\.?|volume)\s*[-:#.]?\s*(\d{1,3})\b|\bS(\d{1,2})E(\d{1,3})\b|#(\d{1,3})\b/i;
                const m = raw.match(re);
                if (!m) return null;
                let partType = 'Part';
                let currentNum = 1;
                if (m[1] && m[2]) {
                    const tok = m[1].replace(/\.$/, '').toLowerCase();
                    if (tok === 'pt') partType = 'Part';
                    else if (tok === 'ep') partType = 'Episode';
                    else if (tok === 'ch') partType = 'Chapter';
                    else if (tok === 'lec') partType = 'Lecture';
                    else if (tok === 'vol') partType = 'Volume';
                    else partType = tok.charAt(0).toUpperCase() + tok.slice(1);
                    currentNum = parseInt(m[2], 10);
                } else if (m[3] && m[4]) {
                    partType = `S${m[3]}E`;
                    currentNum = parseInt(m[4], 10);
                } else if (m[5]) {
                    partType = '#';
                    currentNum = parseInt(m[5], 10);
                }
                if (!Number.isFinite(currentNum)) return null;
                const baseTitle = raw
                    .replace(re, ' ')
                    .replace(/[\[\(\{][^\]\)\}]*[\]\)\}]/g, ' ')
                    .replace(/[|•·–—-]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .split(' ')
                    .slice(0, 7)
                    .join(' ');
                return { baseTitle: baseTitle || raw.slice(0, 40), partType, currentNum, nextNum: currentNum + 1 };
            };

            const extractItemPartNum = (title, partType) => {
                const raw = String(title || '');
                if (!raw) return null;
                if (partType === '#') {
                    const m = raw.match(/#(\d{1,3})\b/);
                    return m ? parseInt(m[1], 10) : null;
                }
                if (/^S\d+E$/i.test(partType)) {
                    const m = raw.match(/\bS\d+E(\d{1,3})\b/i);
                    return m ? parseInt(m[1], 10) : null;
                }
                const m = raw.match(/\b(?:part|pt\.?|episode|ep\.?|chapter|ch\.?|lecture|lec\.?|day|session|class|vol\.?|volume)\s*[-:#.]?\s*(\d{1,3})\b|#(\d{1,3})\b/i);
                if (!m) return null;
                return parseInt(m[1] || m[2], 10);
            };

            let ytmSubsFilterChannel = '';
            let ytmSearchFilter = 'all';
            const ytmActivePlaylist = { playlistId: '', title: '', totalVideos: 0, items: [], loading: false, loadingMore: false, hasMore: false, nextCursorVideoId: '' };

            const loadYtmWatchNext = async (track) => {
                if (!SONORA_YT_API_BASE || !track || !track.videoId) return;
                const seriesInfo = detectSeriesInfo(track.title);
                const ch = getTrackChannelName(track);
                ytmWatchNextState.videoId = track.videoId;
                ytmWatchNextState.title = track.title || '';
                ytmWatchNextState.channel = ch || '';
                ytmWatchNextState.seriesInfo = seriesInfo;
                ytmWatchNextState.loading = true;
                ytmWatchNextState.loadingMore = false;
                ytmWatchNextState.page = 1;
                ytmWatchNextState.hasMore = false;
                ytmWatchNextState.usedSeeds = [track.videoId];
                ytmWatchNextState.items = [];
                if (isYtmActive && ytmWatchNextActive) renderYtmView();

                // 1) Fetch YouTube's ACTUAL Watch-Page "Up Next" / related list in exact order!
                const relRes = await fetchLiveYouTubeRelated(track.videoId, 1);
                if (ytmWatchNextState.videoId !== track.videoId) return;
                const relatedItems = Array.isArray(relRes) ? relRes : (relRes && Array.isArray(relRes.items) ? relRes.items : []);

                let finalItems = Array.isArray(relatedItems) ? relatedItems.filter(v => v && v.videoId && v.videoId !== track.videoId) : [];

                // 2) If watching a numbered Part/Episode video and YouTube's top 2 related items don't already contain Part N+1, boost Part N+1
                if (seriesInfo) {
                    const topHasNext = finalItems.slice(0, 2).some(v => extractItemPartNum(v.title, seriesInfo.partType) === seriesInfo.nextNum);
                    if (!topHasNext) {
                        const pLabel = seriesInfo.partType === '#' ? '#' : `${seriesInfo.partType} `;
                        const nextQ = `${seriesInfo.baseTitle} ${pLabel}${seriesInfo.nextNum}${ch ? ' ' + ch : ''}`.trim();
                        const nextHits = await fetchLiveYouTubeSearch(nextQ, 1);
                        if (ytmWatchNextState.videoId !== track.videoId) return;
                        const matchingNext = (nextHits || []).filter(v => {
                            if (!v || !v.videoId || v.videoId === track.videoId || v.isPlaylist) return false;
                            const num = extractItemPartNum(v.title, seriesInfo.partType);
                            return num !== null && num > seriesInfo.currentNum;
                        });
                        if (matchingNext.length) {
                            const baseTokens = seriesInfo.baseTitle.toLowerCase().split(/\s+/).filter(w => w.length > 2);
                            matchingNext.sort((a, b) => {
                                const score = (v) => {
                                    const num = extractItemPartNum(v.title, seriesInfo.partType);
                                    const delta = num - seriesInfo.currentNum;
                                    const sameCh = ch && String(v.channel || '').toLowerCase() === ch.toLowerCase() ? 1 : 0;
                                    const hits = baseTokens.filter(w => String(v.title || '').toLowerCase().includes(w)).length;
                                    return 10000 - (delta * 100) + (sameCh * 80) + (hits * 10);
                                };
                                return score(b) - score(a);
                            });
                            const seen = new Set();
                            const merged = [];
                            [...matchingNext.slice(0, 3), ...finalItems].forEach(v => {
                                const k = v.isPlaylist ? `pl:${v.playlistId}` : v.videoId;
                                if (!seen.has(k)) {
                                    seen.add(k);
                                    merged.push(v);
                                }
                            });
                            finalItems = merged;
                        }
                    }
                }

                // 3) Fallback to keyword search only if /related returned nothing
                if (!finalItems.length) {
                    const shortTitle = String(track.title || '')
                        .replace(/[\[\(\{][^\]\)\}]*[\]\)\}]/g, ' ')
                        .replace(/[|•·–—]+/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim()
                        .split(' ')
                        .slice(0, 6)
                        .join(' ');
                    const fallback = await fetchLiveYouTubeSearch(`${shortTitle} ${ch}`.trim(), 1);
                    if (ytmWatchNextState.videoId !== track.videoId) return;
                    finalItems = (fallback || []).filter(v => v && v.videoId && v.videoId !== track.videoId);
                }

                ytmWatchNextState.loading = false;
                ytmWatchNextState.items = finalItems.slice(0, 20);
                ytmWatchNextState.page = 1;
                ytmWatchNextState.hasMore = ytmWatchNextState.items.length >= 4;
                if (isYtmActive && ytmWatchNextActive) renderYtmView();
            };

            const loadMoreYtmWatchNext = async () => {
                if (!SONORA_YT_API_BASE || !ytmWatchNextState.videoId || ytmWatchNextState.loading || ytmWatchNextState.loadingMore || !ytmWatchNextState.hasMore) return;
                const activeVid = ytmWatchNextState.videoId;
                const nextPage = (ytmWatchNextState.page || 1) + 1;
                ytmWatchNextState.loadingMore = true;
                if (isYtmActive && ytmWatchNextActive) renderYtmView();

                const used = new Set(ytmWatchNextState.usedSeeds || [activeVid]);
                // Pick an unvisited related video as YouTube watch-page continuation seed
                const candidatePool = (ytmWatchNextState.items || []).filter(v => v && v.videoId && !v.isPlaylist && !used.has(v.videoId));
                const seedItem = candidatePool[Math.min(candidatePool.length - 1, Math.max(0, candidatePool.length - 3))] || candidatePool[0];
                const seedVid = seedItem ? seedItem.videoId : '';
                if (seedVid) ytmWatchNextState.usedSeeds.push(seedVid);

                const shortTitle = String(ytmWatchNextState.title || '')
                    .replace(/[\[\(\{][^\]\)\}]*[\]\)\}]/g, ' ')
                    .replace(/[|•·–—]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .split(' ')
                    .slice(0, 5)
                    .join(' ');
                const fallbackQ = `${shortTitle} ${ytmWatchNextState.channel || ''}`.trim();

                const res = await fetchLiveYouTubeRelated(activeVid, nextPage, seedVid, fallbackQ);
                if (ytmWatchNextState.videoId !== activeVid) return;

                ytmWatchNextState.loadingMore = false;
                const incoming = (res && Array.isArray(res.items)) ? res.items : [];
                const existingIds = new Set([activeVid, ...(ytmWatchNextState.items || []).map(x => x && x.videoId)]);
                const uniqueNew = incoming.filter(v => v && v.videoId && !existingIds.has(v.videoId));

                if (uniqueNew.length) {
                    ytmWatchNextState.items = [...ytmWatchNextState.items, ...uniqueNew];
                    ytmWatchNextState.page = nextPage;
                    ytmWatchNextState.hasMore = nextPage < 5 && Boolean(res.hasMore !== false);
                } else {
                    ytmWatchNextState.hasMore = false;
                }
                if (isYtmActive && ytmWatchNextActive) renderYtmView();
            };

            const openYtmPlaylist = async (plTrack) => {
                if (!plTrack || !plTrack.playlistId) return;
                if (STATE.experienceMode === 'audio') STATE.experienceMode = 'video';
                isWatchMode = true;
                ytmSearchQuery = '';
                ytmWatchNextActive = true;
                shell.classList.add('is-watch-mode');

                ytmActivePlaylist.playlistId = plTrack.playlistId;
                ytmActivePlaylist.title = plTrack.title || 'YouTube Playlist';
                ytmActivePlaylist.totalVideos = 0;
                ytmActivePlaylist.items = [];
                ytmActivePlaylist.loading = true;
                ytmActivePlaylist.loadingMore = false;
                ytmActivePlaylist.hasMore = false;
                ytmActivePlaylist.nextCursorVideoId = '';

                if (plTrack.videoId) {
                    playTrack({ ...plTrack, isPlaylist: false });
                    mountPlayerToYtm();
                    updateNowPlayingBar();
                    shell.classList.add('has-active-player');
                }
                renderYtmView();
                if (feedEl) feedEl.scrollTop = 0;
                window.scrollTo({ top: 0, behavior: 'smooth' });

                const data = await fetchLiveYouTubePlaylist(plTrack.playlistId, plTrack.videoId, '', 0);
                if (ytmActivePlaylist.playlistId !== plTrack.playlistId) return;
                ytmActivePlaylist.loading = false;
                ytmActivePlaylist.title = data.title || plTrack.title || 'YouTube Playlist';
                ytmActivePlaylist.totalVideos = data.totalVideos || data.items.length;
                ytmActivePlaylist.items = data.items || [];
                ytmActivePlaylist.hasMore = Boolean(data.hasMore);
                ytmActivePlaylist.nextCursorVideoId = data.nextCursorVideoId || (ytmActivePlaylist.items.length ? ytmActivePlaylist.items[ytmActivePlaylist.items.length - 1].videoId : '');

                if (ytmActivePlaylist.items.length) {
                    const first = ytmActivePlaylist.items[0];
                    if (first && first.videoId && first.videoId !== STATE.activeVideoId) {
                        playTrack({
                            id: `yt-${first.videoId}`,
                            videoId: first.videoId,
                            playlistId: plTrack.playlistId,
                            title: first.title,
                            channel: first.channel || plTrack.channel || 'YouTube',
                            category: first.channel || 'Playlist',
                            duration: first.duration || '',
                            thumbnail: first.thumbnail
                        });
                        mountPlayerToYtm();
                        updateNowPlayingBar();
                    }
                }
                renderYtmView();
            };

            const miniPlayerEl = document.getElementById('ytm-mini-player');
            const miniMainEl = document.getElementById('ytm-mini-main');
            const miniThumbEl = document.getElementById('ytm-mini-thumb');
            const miniTitleEl = document.getElementById('ytm-mini-title');
            const miniSubEl = document.getElementById('ytm-mini-sub');
            const miniPlayBtn = document.getElementById('ytm-mini-play-btn');
            const miniExpandBtn = document.getElementById('ytm-mini-expand-btn');
            const miniCloseBtn = document.getElementById('ytm-mini-close-btn');

            const MINI_PAUSE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>';
            const MINI_PLAY_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';

            const syncYtmMiniPlayer = () => {
                if (!miniPlayerEl) return;
                const hasLiveIframe = Boolean(document.getElementById('sonora-active-iframe'));
                const track = STATE.activeTrack || (STATE.activeVideoId ? { videoId: STATE.activeVideoId, title: `Video (${STATE.activeVideoId})` } : null);
                const shouldShow = Boolean(
                    isYtmActive &&
                    hasLiveIframe &&
                    track &&
                    track.videoId &&
                    !isWatchMode &&
                    !(typeof ytmShortsState !== 'undefined' && ytmShortsState && ytmShortsState.active)
                );
                shell.classList.toggle('has-mini-player', shouldShow);
                if (!shouldShow) {
                    miniPlayerEl.setAttribute('hidden', '');
                    return;
                }
                miniPlayerEl.removeAttribute('hidden');
                if (miniThumbEl) {
                    const thumb = track.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(track.videoId)}/hqdefault.jpg`;
                    if (miniThumbEl.dataset.vid !== track.videoId) {
                        miniThumbEl.dataset.vid = track.videoId;
                        miniThumbEl.src = thumb;
                        attachThumbnailFallback(miniThumbEl, track.videoId);
                    }
                }
                if (miniTitleEl) miniTitleEl.textContent = track.title || `Video (${track.videoId})`;
                if (miniSubEl) {
                    const ch = getTrackChannelName(track) || track.channel || 'Sonora';
                    miniSubEl.textContent = STATE.isPlaying ? `${ch} · Playing` : `${ch} · Paused`;
                }
                if (miniPlayBtn) {
                    miniPlayBtn.innerHTML = STATE.isPlaying ? MINI_PAUSE_SVG : MINI_PLAY_SVG;
                    miniPlayBtn.title = STATE.isPlaying ? 'Pause' : 'Play';
                    miniPlayBtn.setAttribute('aria-label', STATE.isPlaying ? 'Pause' : 'Play');
                }
            };
            window._syncYtmMiniPlayer = syncYtmMiniPlayer;

            const resumeFromMiniPlayer = () => {
                const track = STATE.activeTrack;
                if (!track || !track.videoId || !document.getElementById('sonora-active-iframe')) return;
                if (ytmShortsState && ytmShortsState.active) {
                    exitShortsMode('home', true);
                }
                isWatchMode = true;
                ytmSearchQuery = '';
                ytmWatchNextActive = true;
                shell.classList.add('is-watch-mode', 'has-active-player');
                mountPlayerToYtm();
                updateNowPlayingBar();
                if (!STATE.isPlaying) {
                    sendIframeCommand('playVideo');
                    STATE.isPlaying = true;
                }
                if (ytmWatchNextState.videoId !== track.videoId || !ytmWatchNextState.items.length) {
                    loadYtmWatchNext(track);
                }
                syncYtmMiniPlayer();
                renderYtmView();
                if (feedEl) feedEl.scrollTop = 0;
            };

            if (miniMainEl) {
                miniMainEl.addEventListener('click', resumeFromMiniPlayer);
                miniMainEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        resumeFromMiniPlayer();
                    }
                });
            }
            if (miniExpandBtn) {
                miniExpandBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    resumeFromMiniPlayer();
                });
            }
            if (miniPlayBtn) {
                miniPlayBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (!document.getElementById('sonora-active-iframe')) return;
                    if (STATE.isPlaying) {
                        sendIframeCommand('pauseVideo');
                        STATE.isPlaying = false;
                        if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                            saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
                        }
                    } else {
                        sendIframeCommand('playVideo');
                        STATE.isPlaying = true;
                    }
                    syncAudioDeckUI();
                    syncYtmMiniPlayer();
                });
            }
            if (miniCloseBtn) {
                miniCloseBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (typeof window._sonoraExitWatchMode === 'function') {
                        window._sonoraExitWatchMode();
                    }
                });
            }

            const exitWatchMode = () => {
                if (STATE.activeVideoId && STATE.lastPosition >= 2) {
                    saveVideoProgress(STATE.activeVideoId, STATE.lastPosition, STATE.lastDuration, true);
                }
                isWatchMode = false;
                ytmWatchNextActive = false;
                ytmActivePlaylist.playlistId = '';
                ytmActivePlaylist.items = [];
                ytmActivePlaylist.loading = false;
                shell.classList.remove('is-watch-mode');
                shell.classList.remove('is-sidebar-drawer-open');
                syncYtmMiniPlayer();
            };

            window._sonoraExitWatchMode = () => {
                exitWatchMode();
                destroyActivePlayerIframe();
                STATE.isPlaying = false;
                STATE.activeVideoId = null;
                STATE.activeTrack = null;
                if (STATE.bgAudio) {
                    try { STATE.bgAudio.pause(); } catch {}
                }
                shell.classList.remove('has-active-player', 'has-mini-player');
                if (playerWrap) playerWrap.setAttribute('hidden', '');
                syncYtmMiniPlayer();
                renderYtmView();
            };

            const sidebarToggleBtn = document.getElementById('ytm-sidebar-toggle-btn');
            if (sidebarToggleBtn) {
                sidebarToggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (shell.classList.contains('is-watch-mode')) {
                        shell.classList.toggle('is-sidebar-drawer-open');
                    } else {
                        shell.classList.toggle('is-sidebar-collapsed');
                    }
                });
            }

            document.addEventListener('click', (e) => {
                if (!shell.classList.contains('is-sidebar-drawer-open')) return;
                if (e.target.closest('#ytm-bottom-nav') || e.target.closest('#ytm-sidebar-toggle-btn')) return;
                shell.classList.remove('is-sidebar-drawer-open');
            });

            const selectAndPlayInYtm = (track, fromSearch = false) => {
                if (!track || !track.videoId) return;
                if (track.isPlaylist && track.playlistId) {
                    openYtmPlaylist(track);
                    return;
                }
                if (STATE.experienceMode === 'audio') STATE.experienceMode = 'video';
                isWatchMode = true;
                shell.classList.add('is-watch-mode');
                playTrack(track);
                mountPlayerToYtm();
                updateNowPlayingBar();
                shell.classList.add('has-active-player');

                if (track.playlistId && track.playlistId === ytmActivePlaylist.playlistId && ytmActivePlaylist.items.length) {
                    ytmSearchQuery = '';
                    ytmWatchNextActive = true;
                    renderYtmView();
                    return;
                }

                ytmActivePlaylist.playlistId = '';
                ytmActivePlaylist.items = [];
                ytmActivePlaylist.loading = false;

                const seriesInfo = detectSeriesInfo(track.title);
                if (fromSearch || seriesInfo || ytmWatchNextActive || SONORA_YT_API_BASE) {
                    ytmSearchQuery = '';
                    ytmWatchNextActive = true;
                    loadYtmWatchNext(track);
                }
                renderYtmView();
                if (feedEl) feedEl.scrollTop = 0;
                window.scrollTo({ top: 0, behavior: 'smooth' });
            };

            // Feature 1: Topic Filter Chips on Home
            const renderYtmHomeTopicChips = () => {
                const bar = document.createElement('div');
                bar.className = 'ytm-topic-chips';
                bar.id = 'ytm-home-topic-chips';
                bar.setAttribute('role', 'tablist');
                bar.setAttribute('aria-label', 'Home Topics');
                YTM_HOME_TOPICS.forEach(topic => {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = `ytm-topic-chip${ytmHomeTopic === topic ? ' active' : ''}`;
                    chip.dataset.topic = topic;
                    chip.textContent = topic;
                    chip.addEventListener('click', () => {
                        if (ytmHomeTopic === topic) return;
                        ytmHomeTopic = topic;
                        renderYtmView();
                    });
                    bar.appendChild(chip);
                });
                feedEl.appendChild(bar);
            };

            // Feature 6: Continue Watching Mini-Row (last 5 watched non-Short videos from STATE.history)
            const renderYtmContinueWatchingSection = () => {
                const hidden = getHiddenVideos();
                const isShortEntry = (t) => Boolean(
                    t && (
                        t.isShort ||
                        String(t.duration || '').trim().toLowerCase() === 'shorts' ||
                        String(t.category || '').trim().toLowerCase() === 'shorts'
                    )
                );
                const recentWatched = (STATE.history || [])
                    .filter(t => t && t.videoId && !hidden.has(t.videoId) && !isShortEntry(t))
                    .slice(0, 5);
                if (!recentWatched.length) return;

                const section = document.createElement('section');
                section.className = 'ytm-trending-section ytm-continue-section';
                section.id = 'ytm-continue-section';

                const header = document.createElement('div');
                header.className = 'ytm-trending-header';
                header.innerHTML = `
                    <div class="ytm-trending-title-wrap">
                        <span class="ytm-trending-title">▶ Continue Watching</span>
                    </div>
                `;
                section.appendChild(header);

                const strip = document.createElement('div');
                strip.className = 'ytm-trending-strip';
                recentWatched.forEach((t) => {
                    const thumb = t.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(t.videoId)}/hqdefault.jpg`;
                    const isPlaying = STATE.activeVideoId === t.videoId;
                    const isActivelyPlaying = Boolean(STATE.isPlaying && isPlaying && document.getElementById('sonora-active-iframe'));
                    const savedProg = getSavedVideoProgress(t.videoId);
                    const curPos = (isActivelyPlaying && STATE.lastPosition >= 2) ? Math.floor(STATE.lastPosition) : savedProg.pos;
                    const curDur = (isActivelyPlaying && STATE.lastDuration > 0) ? Math.floor(STATE.lastDuration) : (savedProg.dur || Math.floor(Number(t.durationSec) || 0));
                    const progressPct = (curPos >= 2 && curDur > 0)
                        ? Math.min(98, Math.max(4, Math.round((curPos / curDur) * 100)))
                        : (curPos >= 2 ? 24 : 0);
                    const resumeLabel = curPos >= 2 ? `Resume ${formatSeconds(curPos)}` : (t.channel || t.category || 'Watched');
                    const card = document.createElement('article');
                    card.className = `ytm-continue-card${isPlaying ? ' playing' : ''}`;
                    card.innerHTML = `
                        <div class="ytm-trending-thumb-wrap">
                            <img src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                            ${t.duration ? `<span class="ytm-trending-dur">${escapeHtml(t.duration)}</span>` : ''}
                            ${progressPct > 0 ? `<div class="ytm-continue-progress"><span style="width:${progressPct}%"></span></div>` : ''}
                        </div>
                        <div class="ytm-trending-meta">
                            <div class="ytm-trending-name">${escapeHtml(t.title || t.videoId)}</div>
                            <div class="ytm-trending-sub">${escapeHtml(resumeLabel)}</div>
                        </div>
                    `;
                    attachThumbnailFallback(card.querySelector('img'), t.videoId);
                    card.addEventListener('click', () => {
                        const latestProg = getSavedVideoProgress(t.videoId);
                        selectAndPlayInYtm({
                            ...t,
                            _resumeFromSaved: true,
                            resumeAt: latestProg.pos || curPos || 0
                        }, false);
                    });
                    strip.appendChild(card);
                });
                section.appendChild(strip);
                feedEl.appendChild(section);
            };

            const loadYtmForYou = async (force = false) => {
                if (!SONORA_YT_API_BASE || ytmForYouState.loading) return;
                const keywords = getForYouSeeds();
                if (!keywords.length) {
                    ytmForYouState.key = '';
                    ytmForYouState.keywords = [];
                    ytmForYouState.items = [];
                    ytmForYouState.fetchedAt = 0;
                    return;
                }
                const key = keywords.map(k => k.toLowerCase()).join('|');
                if (!force && ytmForYouState.key === key && ytmForYouState.items.length && (Date.now() - ytmForYouState.fetchedAt) < YTM_TRENDING_TTL_MS) {
                    return;
                }
                if (!force) {
                    try {
                        const saved = JSON.parse(localStorage.getItem(YTM_FORYOU_CACHE_KEY) || 'null');
                        if (saved && saved.key === key && Array.isArray(saved.items) && saved.items.length && (Date.now() - (saved.ts || 0)) < YTM_TRENDING_TTL_MS) {
                            ytmForYouState.key = key;
                            ytmForYouState.keywords = keywords;
                            ytmForYouState.items = saved.items;
                            ytmForYouState.fetchedAt = saved.ts;
                            if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();
                            return;
                        }
                    } catch {}
                }
                ytmForYouState.loading = true;
                ytmForYouState.key = key;
                ytmForYouState.keywords = keywords;
                if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();

                const lists = await Promise.all(keywords.map(k => fetchLiveYouTubeSearch(k, 1)));
                const seen = new Set();
                const merged = [];
                const maxLen = Math.max(0, ...lists.map(l => (l || []).length));
                for (let i = 0; i < maxLen && merged.length < 15; i++) {
                    for (let kIdx = 0; kIdx < lists.length && merged.length < 15; kIdx++) {
                        const v = lists[kIdx] && lists[kIdx][i];
                        if (v && v.videoId && !seen.has(v.videoId)) {
                            seen.add(v.videoId);
                            merged.push({ ...v, category: keywords[kIdx] });
                        }
                    }
                }
                ytmForYouState.loading = false;
                ytmForYouState.fetchedAt = Date.now();
                ytmForYouState.items = merged;
                if (merged.length) {
                    try {
                        localStorage.setItem(YTM_FORYOU_CACHE_KEY, JSON.stringify({ key, ts: ytmForYouState.fetchedAt, items: merged }));
                    } catch {}
                }
                if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();
            };

            const renderYtmForYouSection = () => {
                if (!SONORA_YT_API_BASE) return;
                const keywords = getForYouSeeds();
                if (!keywords.length) return;
                const key = keywords.map(k => k.toLowerCase()).join('|');
                const stale = ytmForYouState.key !== key || !ytmForYouState.fetchedAt || (Date.now() - ytmForYouState.fetchedAt) >= YTM_TRENDING_TTL_MS;
                if (stale && !ytmForYouState.loading) {
                    loadYtmForYou(false);
                }
                const hidden = getHiddenVideos();
                const visibleItems = (ytmForYouState.items || []).filter(yt => yt && yt.videoId && !hidden.has(yt.videoId));
                if (!ytmForYouState.loading && !visibleItems.length) return;

                const section = document.createElement('section');
                section.className = 'ytm-trending-section ytm-foryou-section';
                section.id = 'ytm-foryou-section';

                const header = document.createElement('div');
                header.className = 'ytm-trending-header';
                const kwLabel = keywords.join(' · ');
                header.innerHTML = `
                    <div class="ytm-trending-title-wrap">
                        <span class="ytm-trending-title">🎯 For You</span>
                        <span class="ytm-foryou-sub" title="${escapeHtml(kwLabel)}">${escapeHtml(kwLabel)}</span>
                    </div>
                    <button type="button" class="ytm-trending-refresh" title="Refresh For You" aria-label="Refresh For You">↻</button>
                `;
                header.querySelector('.ytm-trending-refresh').addEventListener('click', () => {
                    loadYtmForYou(true);
                    showToast('Refreshing recommendations…');
                });
                section.appendChild(header);

                const strip = document.createElement('div');
                strip.className = 'ytm-trending-strip';

                if (ytmForYouState.loading && !visibleItems.length) {
                    for (let i = 0; i < 4; i++) {
                        const sk = document.createElement('div');
                        sk.className = 'ytm-trending-card ytm-trending-skeleton';
                        sk.innerHTML = `<div class="ytm-trending-thumb-wrap"></div><div class="ytm-trending-meta"><div class="ytm-sk-line"></div><div class="ytm-sk-line short"></div></div>`;
                        strip.appendChild(sk);
                    }
                } else {
                    visibleItems.forEach(yt => {
                        const track = {
                            id: `yt-${yt.videoId}`,
                            videoId: yt.videoId,
                            title: yt.title || `YouTube Video (${yt.videoId})`,
                            category: yt.category || yt.channel || 'For You',
                            channel: yt.channel || 'YouTube',
                            duration: yt.duration || '',
                            thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                        };
                        const isFav = STATE.favorites.includes(track.videoId);
                        const isSaved = STATE.items.some(i => i.videoId === track.videoId);
                        const isPlaying = STATE.activeVideoId === track.videoId;
                        const card = document.createElement('article');
                        card.className = `ytm-trending-card${isPlaying ? ' playing' : ''}`;
                        card.innerHTML = `
                            <div class="ytm-trending-thumb-wrap">
                                <img src="${escapeHtml(track.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                                ${track.duration ? `<span class="ytm-trending-dur">${escapeHtml(track.duration)}</span>` : ''}
                            </div>
                            <div class="ytm-trending-meta">
                                <div class="ytm-trending-name">${escapeHtml(track.title)}</div>
                                <div class="ytm-trending-sub">${escapeHtml(track.channel)}</div>
                            </div>
                            <div class="ytm-trending-actions">
                                <button type="button" class="ytm-tr-act-btn ytm-tr-like${isFav ? ' is-active-like' : ''}" title="${isFav ? 'Unlike' : 'Like'}">${YT_ICONS.like(isFav)}</button>
                                <button type="button" class="ytm-tr-act-btn ytm-tr-save${isSaved ? ' is-active-save' : ''}" title="${isSaved ? 'Saved in Watch Later' : 'Save to Watch Later'}">${YT_ICONS.watchLater(isSaved)}</button>
                                <button type="button" class="ytm-tr-act-btn ytm-tr-queue" title="Add to Queue">${YT_ICONS.queue()}</button>
                            </div>
                        `;
                        attachThumbnailFallback(card.querySelector('img'), track.videoId);
                        card.addEventListener('click', (e) => {
                            if (e.target.closest('.ytm-trending-actions')) return;
                            selectAndPlayInYtm(track, false);
                        });
                        card.querySelector('.ytm-tr-like').addEventListener('click', (e) => {
                            e.stopPropagation();
                            toggleFavorite(track);
                        });
                        card.querySelector('.ytm-tr-save').addEventListener('click', (e) => {
                            e.stopPropagation();
                            toggleSaveTrack(track);
                        });
                        card.querySelector('.ytm-tr-queue').addEventListener('click', (e) => {
                            e.stopPropagation();
                            addToQueue(track);
                        });
                        strip.appendChild(card);
                    });
                }

                section.appendChild(strip);
                feedEl.appendChild(section);
            };
            const YTM_FEED_TABS = new Set(['home', 'subs', 'music', 'live', 'podcast']);
            const YTM_TAB_META = {
                home: { title: '✨ Recommended Mix', empty: 'Loading YouTube home mix…' },
                subs: { title: '📺 Subscriptions & Channels', empty: 'No subscription videos available right now.' },
                music: { title: '🎵 Music Hits', empty: 'No music videos available right now.' },
                live: { title: '🔴 Live Now', empty: 'No live streams available right now.' },
                podcast: { title: '🎙️ Podcasts & Talks', empty: 'No podcasts available right now.' }
            };

            const YTM_HOME_CACHE_KEY = 'sonora-ytm-home-cache-v1';

            // -----------------------------------------------------------------
            // SHORTS ENGINE: Home Inline Shorts Shelf + Full-Screen Vertical Shorts
            // -----------------------------------------------------------------
            const shortsStageEl = document.getElementById('ytm-shorts-stage');
            const shortsViewportEl = document.getElementById('ytm-shorts-viewport');
            const shortsStageInnerEl = document.getElementById('ytm-shorts-stage-inner');
            const shortsCardEl = document.getElementById('ytm-shorts-card');
            const shortsVolBtn = document.getElementById('ytm-shorts-vol-btn');
            const shortsMoreBtn = document.getElementById('ytm-shorts-more-btn');
            const shortsSheetOverlayEl = document.getElementById('ytm-shorts-sheet-overlay');
            const shortsSheetBackdropEl = document.getElementById('ytm-shorts-sheet-backdrop');
            const shortsSheetListEl = document.getElementById('ytm-shorts-sheet-list');
            const shortsHairlineFillEl = document.getElementById('ytm-shorts-hairline-fill');
            const shortsPlayerMountEl = document.getElementById('ytm-shorts-player-mount');
            const shortsGestureLayerEl = document.getElementById('ytm-shorts-gesture-layer');
            const shortsTapFeedbackEl = document.getElementById('ytm-shorts-tap-feedback');
            const shortsBackdropImgEl = document.getElementById('ytm-shorts-backdrop-img');
            const shortsLoadingEl = document.getElementById('ytm-shorts-loading');
            const shortsUnavailEl = document.getElementById('ytm-shorts-unavail');
            const shortsSkipBtn = document.getElementById('ytm-shorts-skip-btn');
            const shortsExitBtn = document.getElementById('ytm-shorts-exit-btn');
            const shortsMuteBtn = document.getElementById('ytm-shorts-mute-btn');
            const shortsCounterEl = document.getElementById('ytm-shorts-counter');
            const shortsAvatarEl = document.getElementById('ytm-shorts-avatar');
            const shortsChannelEl = document.getElementById('ytm-shorts-channel');
            const shortsFollowBtn = document.getElementById('ytm-shorts-follow-btn');
            const shortsTitleEl = document.getElementById('ytm-shorts-title');
            const shortsMetaSubEl = document.getElementById('ytm-shorts-meta-sub');
            const shortsLikeBtn = document.getElementById('ytm-shorts-like-btn');
            const shortsSaveBtn = document.getElementById('ytm-shorts-save-btn');
            const shortsShareBtn = document.getElementById('ytm-shorts-share-btn');
            const shortsLoopBtn = document.getElementById('ytm-shorts-loop-btn');
            const shortsLoopLabelEl = document.getElementById('ytm-shorts-loop-label');
            const shortsHideBtn = document.getElementById('ytm-shorts-hide-btn');
            const shortsPrevBtn = document.getElementById('ytm-shorts-prev-btn');
            const shortsNextBtn = document.getElementById('ytm-shorts-next-btn');
            const shortsMobPrevBtn = document.getElementById('ytm-shorts-mob-prev');
            const shortsMobNextBtn = document.getElementById('ytm-shorts-mob-next');
            const shortsNextPeekBtn = document.getElementById('ytm-shorts-next-peek');
            const shortsPeekThumbEl = document.getElementById('ytm-shorts-peek-thumb');
            const shortsPeekTitleEl = document.getElementById('ytm-shorts-peek-title');

            const ytmHomeShortsState = {
                items: [],
                loading: false,
                fetchedAt: 0,
                topic: ''
            };

            const ytmShortsState = {
                active: false,
                items: [],
                index: 0,
                page: 1,
                hasMore: true,
                loading: false,
                loadingMore: false,
                fetchedAt: 0,
                topic: '',
                autoNext: true,
                iframeReady: false,
                isPlaying: true,
                isMuted: false,
                captionsOn: false,
                clearScreen: false,
                playbackRate: 1,
                quality: 'default',
                currentVideoId: '',
                lastEndedVid: '',
                shortDuration: 0,
                pendingAdvanceAfterLoad: false,
                fallbackTopicIdx: 0,
                lastNavAt: 0
            };

            const SHORTS_VOL_ON_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
            const SHORTS_VOL_OFF_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

            const syncShortsMuteBtn = () => {
                if (!shortsVolBtn) return;
                shortsVolBtn.classList.toggle('is-muted', Boolean(ytmShortsState.isMuted));
                shortsVolBtn.innerHTML = ytmShortsState.isMuted ? SHORTS_VOL_OFF_SVG : SHORTS_VOL_ON_SVG;
                shortsVolBtn.title = ytmShortsState.isMuted ? 'Unmute' : 'Mute';
                shortsVolBtn.setAttribute('aria-label', ytmShortsState.isMuted ? 'Unmute Short' : 'Mute Short');
            };

            const getRelatedHomeShortsTopic = () => {
                if (ytmHomeTopic && ytmHomeTopic !== 'All') return ytmHomeTopic;
                const recent = getRecentSearches();
                if (recent && recent.length && recent[0]) return recent[0];
                if (STATE.history && STATE.history.length) {
                    const lastH = STATE.history[0];
                    if (lastH && lastH.category && !/^(youtube|sonora|liked|playlist|up next|shorts)$/i.test(lastH.category)) {
                        return lastH.category;
                    }
                }
                const hr = new Date().getHours();
                if (hr >= 6 && hr < 11) return 'Yoga Health News';
                if (hr >= 11 && hr < 18) return 'AI Tech Cricket';
                return 'Music Comedy Bollywood';
            };

            const loadYtmHomeShorts = async (topic = '', force = false) => {
                if (!SONORA_YT_API_BASE || ytmHomeShortsState.loading) return;
                const targetTopic = String(topic || '').trim();
                const personalKws = (ytmHomeTopic === 'All' && window.SonoraKeywordStore)
                    ? window.SonoraKeywordStore.getPersonalKeywords({ maxSearch: 6, maxInterest: 6 })
                    : [];
                const cacheSig = personalKws.length
                    ? `personal:${personalKws.map(k => k.keyword).join('|')}`
                    : `topic:${targetTopic}`;
                const ttl = window.SonoraKeywordStore ? window.SonoraKeywordStore.DEFAULT_CACHE_TTL_MS : YTM_TRENDING_TTL_MS;
                const fresh = !force
                    && ytmHomeShortsState.topic === cacheSig
                    && ytmHomeShortsState.items.length > 0
                    && (Date.now() - ytmHomeShortsState.fetchedAt) < ttl;
                if (fresh) return;

                ytmHomeShortsState.loading = true;
                let mergedItems = [];

                if (personalKws.length) {
                    const buckets = personalKws.map(k => ({ keyword: k.keyword, items: [] }));
                    const uncached = [];
                    personalKws.forEach((k, idx) => {
                        const cached = !force ? window.SonoraKeywordStore.getCachedKeywordItems('shorts_kw', k.keyword, ttl) : null;
                        if (cached && cached.length) {
                            buckets[idx].items = cached;
                        } else {
                            uncached.push(idx);
                        }
                    });

                    // Also include base category Shorts pool so personal keywords lead and categories fill the rest
                    const basePromise = fetchLiveYouTubeShorts(1, targetTopic, force).catch(() => ({ items: [] }));

                    if (uncached.length) {
                        await Promise.allSettled(uncached.map(async (idx) => {
                            const kw = personalKws[idx].keyword;
                            try {
                                const res = await fetchLiveYouTubeShorts(1, kw, force);
                                const sliced = (res && Array.isArray(res.items) ? res.items : []).slice(0, 6);
                                if (sliced.length) {
                                    buckets[idx].items = sliced;
                                    window.SonoraKeywordStore.setCachedKeywordItems('shorts_kw', kw, sliced);
                                }
                            } catch {}
                        }));
                    }

                    const baseRes = await basePromise;
                    const seen = new Set();
                    const personalShorts = interleaveKeywordBuckets(buckets, seen);
                    const baseShorts = ((baseRes && Array.isArray(baseRes.items)) ? baseRes.items : []).filter(s => s && s.videoId && !seen.has(s.videoId));
                    // Interleave personal Shorts (priority 2:1) with category Shorts
                    let pIdx = 0;
                    let bIdx = 0;
                    while (pIdx < personalShorts.length || bIdx < baseShorts.length) {
                        if (pIdx < personalShorts.length) mergedItems.push(personalShorts[pIdx++]);
                        if (pIdx < personalShorts.length) mergedItems.push(personalShorts[pIdx++]);
                        if (bIdx < baseShorts.length) mergedItems.push(baseShorts[bIdx++]);
                    }
                } else {
                    const res = await fetchLiveYouTubeShorts(1, targetTopic, force);
                    mergedItems = (res && Array.isArray(res.items)) ? res.items : [];
                }

                ytmHomeShortsState.loading = false;
                ytmHomeShortsState.topic = cacheSig;
                ytmHomeShortsState.fetchedAt = Date.now();
                if (mergedItems.length) {
                    ytmHomeShortsState.items = mergedItems;
                    if (isYtmActive && currentSection === 'home' && !ytmSearchQuery && !ytmShortsState.active) {
                        const prevScroll = feedEl ? feedEl.scrollTop : 0;
                        renderYtmView();
                        if (feedEl && prevScroll > 0) feedEl.scrollTop = prevScroll;
                    }
                }
            };

            const sendShortsIframeCommand = (func, args = []) => {
                const f = document.getElementById('sonora-shorts-iframe');
                if (!f || !f.contentWindow) return;
                try {
                    f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
                } catch {}
            };

            const stopShortsIframe = () => {
                ytmShortsState.iframeReady = false;
                ytmShortsState.currentVideoId = '';
                if (!shortsPlayerMountEl) return;
                const existing = shortsPlayerMountEl.querySelectorAll('iframe');
                existing.forEach(f => {
                    try {
                        if (f.contentWindow) {
                            f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'stopVideo', args: [] }), '*');
                        }
                        f.src = 'about:blank';
                        f.remove();
                    } catch {}
                });
                shortsPlayerMountEl.innerHTML = '';
            };

            const getActiveShortItem = () => {
                if (!ytmShortsState.items.length) return null;
                const idx = Math.max(0, Math.min(ytmShortsState.items.length - 1, ytmShortsState.index));
                return ytmShortsState.items[idx] || null;
            };

            const syncShortsActionButtons = () => {
                const item = getActiveShortItem();
                if (!item) return;
                const isFav = STATE.favorites.includes(item.videoId);
                const isSaved = STATE.items.some(i => i && i.videoId === item.videoId);
                const chName = (item.channel && item.channel !== 'YouTube Shorts') ? item.channel : '';
                const isFollowing = chName ? getFollowedChannels().some(c => c.toLowerCase() === chName.toLowerCase()) : false;

                if (shortsLikeBtn) {
                    shortsLikeBtn.classList.toggle('is-liked', isFav);
                    const svg = shortsLikeBtn.querySelector('svg');
                    if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
                }
                if (shortsSaveBtn) {
                    shortsSaveBtn.classList.toggle('is-saved', isSaved);
                }
                if (shortsFollowBtn) {
                    if (!chName) {
                        shortsFollowBtn.hidden = true;
                    } else {
                        shortsFollowBtn.hidden = false;
                        shortsFollowBtn.classList.toggle('is-following', isFollowing);
                        shortsFollowBtn.textContent = isFollowing ? 'Following ✓' : '+ Follow';
                    }
                }
                if (shortsLoopBtn) {
                    shortsLoopBtn.classList.toggle('is-loop', !ytmShortsState.autoNext);
                    if (shortsLoopLabelEl) shortsLoopLabelEl.textContent = ytmShortsState.autoNext ? 'Auto' : 'Loop';
                }
                syncShortsMuteBtn();
                const atStart = ytmShortsState.index <= 0;
                const atEnd = ytmShortsState.index >= ytmShortsState.items.length - 1 && !ytmShortsState.hasMore;
                if (shortsPrevBtn) shortsPrevBtn.disabled = atStart;
                if (shortsMobPrevBtn) shortsMobPrevBtn.disabled = atStart;
                if (shortsNextBtn) shortsNextBtn.disabled = atEnd;
                if (shortsMobNextBtn) shortsMobNextBtn.disabled = atEnd;
            };

            const mountOrLoadShortVideo = (item) => {
                if (!shortsPlayerMountEl || !item || !item.videoId) return;
                if (shortsUnavailEl) shortsUnavailEl.setAttribute('hidden', '');
                const vid = item.videoId;
                ytmShortsState.currentVideoId = vid;
                ytmShortsState.lastEndedVid = '';
                ytmShortsState.shortDuration = 0;
                ytmShortsState.isPlaying = true;
                if (shortsHairlineFillEl) shortsHairlineFillEl.style.width = '0%';

                const existingFrame = document.getElementById('sonora-shorts-iframe');
                if (existingFrame && ytmShortsState.iframeReady) {
                    sendShortsIframeCommand('loadVideoById', [vid]);
                    sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
                    if (ytmShortsState.playbackRate !== 1) {
                        sendShortsIframeCommand('setPlaybackRate', [ytmShortsState.playbackRate]);
                    }
                    sendShortsIframeCommand('playVideo');
                    return;
                }

                stopShortsIframe();
                ytmShortsState.currentVideoId = vid;
                ytmShortsState.isPlaying = true;
                const src = getShortsPlayerSrc(STATE.mode, vid);
                shortsPlayerMountEl.innerHTML = `
                    <iframe
                        id="sonora-shorts-iframe"
                        src="${src}"
                        title="${escapeHtml(item.title || 'Sonora Short')}"
                        sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        allowfullscreen
                        webkitallowfullscreen
                        mozallowfullscreen
                        referrerpolicy="strict-origin-when-cross-origin">
                    </iframe>
                `;
                const mounted = document.getElementById('sonora-shorts-iframe');
                if (mounted) {
                    const targetOrigin = STATE.mode === 'official' ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
                    const registerShortsTelemetry = () => {
                        try {
                            if (mounted.contentWindow) {
                                mounted.contentWindow.postMessage(JSON.stringify({
                                    event: 'listening',
                                    id: 2,
                                    channel: 'widget'
                                }), targetOrigin);
                                sendShortsIframeCommand('addEventListener', ['onStateChange']);
                                sendShortsIframeCommand('addEventListener', ['onError']);
                            }
                        } catch {}
                    };
                    mounted.addEventListener('load', () => {
                        registerShortsTelemetry();
                        setTimeout(registerShortsTelemetry, 350);
                        setTimeout(registerShortsTelemetry, 950);
                    });
                }
            };

            const loadMoreShortsIfNeeded = async (force = false) => {
                if (!SONORA_YT_API_BASE) return;
                const remaining = ytmShortsState.items.length - 1 - ytmShortsState.index;
                if (!force && (remaining > 4 || !ytmShortsState.hasMore || ytmShortsState.loadingMore)) return;
                if (ytmShortsState.loadingMore) return;

                const isInitial = ytmShortsState.items.length === 0;
                let nextPage = isInitial ? 1 : (ytmShortsState.page + 1);
                let fetchTopic = ytmShortsState.topic;
                // Endless Shorts: when current topic finishes page 8, rotate into the next category/mix topic automatically
                if (!isInitial && nextPage > 8) {
                    const rotateTopics = ['', ...YTM_HOME_TOPICS.slice(1)];
                    fetchTopic = rotateTopics[ytmShortsState.fallbackTopicIdx % rotateTopics.length];
                    ytmShortsState.fallbackTopicIdx += 1;
                    ytmShortsState.topic = fetchTopic;
                    nextPage = 1;
                }
                if (isInitial) {
                    ytmShortsState.loading = true;
                    if (shortsLoadingEl) shortsLoadingEl.removeAttribute('hidden');
                } else {
                    ytmShortsState.loadingMore = true;
                }

                const res = await fetchLiveYouTubeShorts(nextPage, fetchTopic, false);
                ytmShortsState.loading = false;
                ytmShortsState.loadingMore = false;
                if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');

                if (res && Array.isArray(res.items) && res.items.length) {
                    const hiddenSet = getHiddenVideos();
                    const existingIds = new Set(ytmShortsState.items.map(x => x && x.videoId));
                    const freshItems = res.items.filter(x => x && x.videoId && !existingIds.has(x.videoId) && !hiddenSet.has(x.videoId));
                    ytmShortsState.items = [...ytmShortsState.items, ...freshItems];
                    ytmShortsState.page = res.page || nextPage;
                    ytmShortsState.hasMore = true;
                    ytmShortsState.fetchedAt = Date.now();
                    if (isInitial && ytmShortsState.active && ytmShortsState.items.length) {
                        ytmShortsState.index = 0;
                        ytmShortsState.pendingAdvanceAfterLoad = false;
                        renderCurrentShort(0);
                    } else if (ytmShortsState.active) {
                        if (ytmShortsState.pendingAdvanceAfterLoad && ytmShortsState.index + 1 < ytmShortsState.items.length) {
                            ytmShortsState.pendingAdvanceAfterLoad = false;
                            ytmShortsState.index += 1;
                            renderCurrentShort(1);
                        } else {
                            ytmShortsState.pendingAdvanceAfterLoad = false;
                            renderShortsPeekAndCounter();
                            syncShortsActionButtons();
                        }
                    }
                } else {
                    // Rotate topic once if current topic returned empty
                    const rotateTopics = ['', ...YTM_HOME_TOPICS.slice(1)];
                    ytmShortsState.topic = rotateTopics[ytmShortsState.fallbackTopicIdx % rotateTopics.length];
                    ytmShortsState.fallbackTopicIdx += 1;
                    ytmShortsState.page = 0;
                    ytmShortsState.hasMore = ytmShortsState.fallbackTopicIdx < rotateTopics.length + 2;
                    ytmShortsState.pendingAdvanceAfterLoad = false;
                    syncShortsActionButtons();
                }
            };

            const renderShortsPeekAndCounter = () => {
                const total = ytmShortsState.items.length;
                if (shortsCounterEl) {
                    shortsCounterEl.textContent = total ? `${ytmShortsState.index + 1} / ${total}${ytmShortsState.hasMore ? '+' : ''}` : '0 / 0';
                }
                const nextItem = ytmShortsState.items[ytmShortsState.index + 1] || null;
                if (shortsNextPeekBtn) {
                    if (nextItem) {
                        shortsNextPeekBtn.removeAttribute('hidden');
                        if (shortsPeekThumbEl) {
                            shortsPeekThumbEl.src = nextItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(nextItem.videoId)}/hqdefault.jpg`;
                            attachThumbnailFallback(shortsPeekThumbEl, nextItem.videoId);
                        }
                        if (shortsPeekTitleEl) {
                            shortsPeekTitleEl.textContent = `Next: ${nextItem.title || 'Short'}`;
                        }
                    } else {
                        shortsNextPeekBtn.setAttribute('hidden', '');
                    }
                }
            };

            const closeShortsOptionsSheet = () => {
                if (shortsSheetOverlayEl) shortsSheetOverlayEl.setAttribute('hidden', '');
            };

            const setShortsClearScreen = (enabled) => {
                ytmShortsState.clearScreen = Boolean(enabled);
                if (shortsStageEl) shortsStageEl.classList.toggle('is-clear-screen', ytmShortsState.clearScreen);
            };

            const openShortsOptionsSheet = () => {
                if (!shortsSheetOverlayEl || !shortsSheetListEl) return;
                const item = getActiveShortItem();
                if (!item) return;

                const speedSteps = [0.5, 0.75, 1, 1.25, 1.5, 2];
                const qualitySteps = [
                    { key: 'default', label: 'Auto' },
                    { key: 'hd1080', label: '1080p HD' },
                    { key: 'hd720', label: '720p HD' },
                    { key: 'large', label: '480p' },
                    { key: 'medium', label: '360p' }
                ];
                const curQualityObj = qualitySteps.find(q => q.key === ytmShortsState.quality) || qualitySteps[0];
                const chName = (item.channel && item.channel !== 'YouTube Shorts') ? item.channel : '';

                const rows = [
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
                        label: 'Clear screen',
                        value: ytmShortsState.clearScreen ? 'On' : 'Off',
                        action: () => {
                            setShortsClearScreen(!ytmShortsState.clearScreen);
                            closeShortsOptionsSheet();
                            if (ytmShortsState.clearScreen) showToast('Clear screen — tap anywhere to show controls');
                        }
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M9 10H7a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2"/><path d="M17 10h-2a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2"/></svg>',
                        label: 'Captions',
                        value: ytmShortsState.captionsOn ? 'On ›' : 'Off ›',
                        action: () => {
                            ytmShortsState.captionsOn = !ytmShortsState.captionsOn;
                            sendShortsIframeCommand(ytmShortsState.captionsOn ? 'loadModule' : 'unloadModule', ['captions']);
                            showToast(ytmShortsState.captionsOn ? 'Captions enabled' : 'Captions turned off');
                            openShortsOptionsSheet();
                        }
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
                        label: 'Playback speed',
                        value: `${ytmShortsState.playbackRate === 1 ? 'Normal' : `${ytmShortsState.playbackRate}x`} ›`,
                        action: () => {
                            const idx = speedSteps.indexOf(ytmShortsState.playbackRate);
                            const nextRate = speedSteps[(idx + 1) % speedSteps.length];
                            ytmShortsState.playbackRate = nextRate;
                            sendShortsIframeCommand('setPlaybackRate', [nextRate]);
                            showToast(`Playback speed: ${nextRate === 1 ? 'Normal (1x)' : `${nextRate}x`}`);
                            openShortsOptionsSheet();
                        }
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
                        label: 'Quality',
                        value: `${curQualityObj.label} ›`,
                        action: () => {
                            const qIdx = qualitySteps.findIndex(q => q.key === ytmShortsState.quality);
                            const nextQ = qualitySteps[(qIdx + 1) % qualitySteps.length];
                            ytmShortsState.quality = nextQ.key;
                            sendShortsIframeCommand('setPlaybackQuality', [nextQ.key]);
                            showToast(`Quality: ${nextQ.label}`);
                            openShortsOptionsSheet();
                        }
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
                        label: 'After Short ends',
                        value: ytmShortsState.autoNext ? 'Auto-Next ↓' : 'Loop 🔁',
                        action: () => {
                            ytmShortsState.autoNext = !ytmShortsState.autoNext;
                            syncShortsActionButtons();
                            showToast(ytmShortsState.autoNext ? 'Auto-Next Short enabled ↓' : 'Loop current Short enabled 🔁');
                            openShortsOptionsSheet();
                        }
                    },
                    { divider: true },
                    {
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/></svg>',
                        label: 'Not interested',
                        value: '',
                        action: () => {
                            closeShortsOptionsSheet();
                            hideVideoId(item.videoId, item.title);
                            ytmShortsState.items.splice(ytmShortsState.index, 1);
                            if (ytmShortsState.index >= ytmShortsState.items.length) {
                                ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                            }
                            renderCurrentShort(1);
                        }
                    }
                ];

                if (chName) {
                    rows.push({
                        icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
                        label: `Don't recommend ${chName}`,
                        value: '',
                        action: () => {
                            closeShortsOptionsSheet();
                            hideChannelName(chName);
                            ytmShortsState.items = ytmShortsState.items.filter(s => !s || String(s.channel || '').toLowerCase() !== chName.toLowerCase());
                            if (ytmShortsState.index >= ytmShortsState.items.length) {
                                ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                            }
                            renderCurrentShort(1);
                        }
                    });
                }

                rows.push({
                    icon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
                    label: 'Share Short',
                    value: '',
                    action: () => {
                        closeShortsOptionsSheet();
                        shareSonoraTrack({ videoId: item.videoId, title: item.title || 'Sonora Short' });
                    }
                });

                shortsSheetListEl.innerHTML = '';
                rows.forEach(r => {
                    if (r.divider) {
                        const div = document.createElement('div');
                        div.className = 'ytm-shorts-sheet-divider';
                        shortsSheetListEl.appendChild(div);
                        return;
                    }
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'ytm-shorts-sheet-row';
                    btn.innerHTML = `
                        <span class="ytm-shorts-sheet-left">
                            <span class="ytm-shorts-sheet-icon">${r.icon}</span>
                            <span>${escapeHtml(r.label)}</span>
                        </span>
                        ${r.value ? `<span class="ytm-shorts-sheet-val">${escapeHtml(r.value)}</span>` : ''}
                    `;
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        r.action();
                    });
                    shortsSheetListEl.appendChild(btn);
                });
                shortsSheetOverlayEl.removeAttribute('hidden');
            };

            const renderCurrentShort = (animDir = 0) => {
                if (!ytmShortsState.active) return;
                closeShortsOptionsSheet();
                setShortsClearScreen(false);
                const item = getActiveShortItem();
                if (!item) {
                    if (!ytmShortsState.loading) loadMoreShortsIfNeeded(true);
                    return;
                }

                if (shortsStageInnerEl && animDir !== 0) {
                    const cls = animDir > 0 ? 'is-slide-up' : 'is-slide-down';
                    shortsStageInnerEl.classList.add(cls);
                    setTimeout(() => {
                        if (shortsStageInnerEl) shortsStageInnerEl.classList.remove('is-slide-up', 'is-slide-down');
                    }, 180);
                }

                const chName = item.channel || 'YouTube Shorts';
                const initial = (chName.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
                if (shortsAvatarEl) shortsAvatarEl.textContent = initial;
                if (shortsChannelEl) shortsChannelEl.textContent = chName;
                if (shortsTitleEl) shortsTitleEl.textContent = item.title || 'YouTube Short';
                const metaParts = [];
                if (item.views) metaParts.push(item.views);
                if (item.published) metaParts.push(item.published);
                if (item.category && item.category !== 'Shorts') metaParts.push(item.category);
                if (shortsMetaSubEl) shortsMetaSubEl.textContent = metaParts.join(' · ');

                if (shortsBackdropImgEl) {
                    shortsBackdropImgEl.src = item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`;
                    attachThumbnailFallback(shortsBackdropImgEl, item.videoId);
                }

                // Track in Watch History without disturbing active normal player state
                const histIdx = STATE.history.findIndex(h => h && h.videoId === item.videoId);
                if (histIdx > -1) STATE.history.splice(histIdx, 1);
                STATE.history.unshift({
                    id: `yt-${item.videoId}`,
                    videoId: item.videoId,
                    title: item.title || item.videoId,
                    channel: chName,
                    category: item.category || 'Shorts',
                    views: item.views || '',
                    published: item.published || '',
                    duration: 'Shorts',
                    isShort: true,
                    thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`,
                    playedAt: Date.now()
                });
                if (STATE.history.length > 50) STATE.history.pop();
                saveState();

                renderShortsPeekAndCounter();
                syncShortsActionButtons();
                mountOrLoadShortVideo(item);
                loadMoreShortsIfNeeded(false);
            };

            const goToShortDelta = (delta) => {
                if (!ytmShortsState.active || !ytmShortsState.items.length) return;
                const now = Date.now();
                if ((now - ytmShortsState.lastNavAt) < 220) return;
                const nextIdx = ytmShortsState.index + delta;
                if (nextIdx < 0) return;
                if (nextIdx >= ytmShortsState.items.length) {
                    if (ytmShortsState.hasMore) {
                        ytmShortsState.pendingAdvanceAfterLoad = true;
                        loadMoreShortsIfNeeded(true);
                        showToast('Loading more Shorts…');
                    } else {
                        showToast('You reached the end of Shorts');
                    }
                    return;
                }
                ytmShortsState.lastNavAt = now;
                ytmShortsState.index = nextIdx;
                renderCurrentShort(delta);
            };

            const openShortsMode = (seedItems = null, startIndex = 0, topic = '') => {
                // Stop normal video player cleanly so two videos never overlap audio
                exitWatchMode();
                destroyActivePlayerIframe();
                STATE.isPlaying = false;
                if (STATE.bgAudio) {
                    try { STATE.bgAudio.pause(); } catch {}
                }
                shell.classList.remove('has-active-player', 'has-mini-player', 'is-scroll-chrome-hidden', 'is-sidebar-drawer-open');
                if (playerWrap) playerWrap.setAttribute('hidden', '');
                syncYtmMiniPlayer();

                ytmSearchQuery = '';
                currentSection = 'shorts';
                ytmShortsState.active = true;
                shell.classList.add('is-shorts-mode');
                if (shortsStageEl) shortsStageEl.removeAttribute('hidden');

                if (topTabsEl) {
                    topTabsEl.querySelectorAll('.ytm-top-tab').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.ytmTab === 'shorts');
                    });
                }
                if (bottomNavEl) {
                    bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.ytmNav === 'shorts');
                    });
                }

                if (Array.isArray(seedItems) && seedItems.length) {
                    const hiddenSet = getHiddenVideos();
                    const cleanSeed = seedItems.filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
                    if (cleanSeed.length) {
                        ytmShortsState.items = cleanSeed.slice();
                        ytmShortsState.index = Math.max(0, Math.min(cleanSeed.length - 1, startIndex || 0));
                        ytmShortsState.topic = String(topic || '').trim();
                        ytmShortsState.page = 1;
                        ytmShortsState.hasMore = true;
                        ytmShortsState.fetchedAt = Date.now();
                        renderCurrentShort(0);
                        return;
                    }
                }

                if (!ytmShortsState.items.length && ytmHomeShortsState.items.length) {
                    const hiddenSet = getHiddenVideos();
                    ytmShortsState.items = ytmHomeShortsState.items.filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
                    ytmShortsState.index = 0;
                    ytmShortsState.topic = ytmHomeShortsState.topic || '';
                    ytmShortsState.page = 1;
                    ytmShortsState.hasMore = true;
                    ytmShortsState.fetchedAt = Date.now();
                }

                if (ytmShortsState.items.length) {
                    renderCurrentShort(0);
                } else {
                    ytmShortsState.topic = '';
                    ytmShortsState.page = 1;
                    ytmShortsState.hasMore = true;
                    const personalForShorts = window.SonoraKeywordStore
                        ? window.SonoraKeywordStore.getPersonalKeywords({ maxSearch: 6, maxInterest: 6 })
                        : [];
                    if (personalForShorts.length) {
                        if (shortsLoadingEl) shortsLoadingEl.removeAttribute('hidden');
                        loadYtmHomeShorts(getRelatedHomeShortsTopic(), false).then(() => {
                            if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');
                            if (!ytmShortsState.active) return;
                            const hiddenSet = getHiddenVideos();
                            const seeded = (ytmHomeShortsState.items || []).filter(x => x && x.videoId && !hiddenSet.has(x.videoId));
                            if (seeded.length) {
                                ytmShortsState.items = seeded;
                                ytmShortsState.index = 0;
                                ytmShortsState.page = 1;
                                ytmShortsState.hasMore = true;
                                renderCurrentShort(0);
                            } else {
                                loadMoreShortsIfNeeded(true);
                            }
                        });
                    } else {
                        loadMoreShortsIfNeeded(true);
                    }
                }
            };

            const exitShortsMode = (targetSection = 'home', skipRender = false) => {
                if (!ytmShortsState.active && !shell.classList.contains('is-shorts-mode')) return;
                closeShortsOptionsSheet();
                setShortsClearScreen(false);
                stopShortsIframe();
                ytmShortsState.active = false;
                shell.classList.remove('is-shorts-mode');
                if (shortsStageEl) shortsStageEl.setAttribute('hidden', '');
                if (shortsLoadingEl) shortsLoadingEl.setAttribute('hidden', '');
                if (shortsUnavailEl) shortsUnavailEl.setAttribute('hidden', '');
                if (!skipRender) {
                    setSection(targetSection || 'home');
                }
            };

            const createYtmShortsShelfEl = (shortsItems, topicLabel = '') => {
                const shelf = document.createElement('section');
                shelf.className = 'ytm-shorts-shelf';
                shelf.setAttribute('aria-label', 'Shorts');
                const hdr = document.createElement('div');
                hdr.className = 'ytm-shorts-shelf-hdr';
                hdr.innerHTML = `
                    <div class="ytm-shorts-shelf-title">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
                            <path d="M17.77 10.32l-1.2-.5L18 9.06a3.74 3.74 0 0 0-3.5-6.62L6 6.94a3.74 3.74 0 0 0 .23 6.74l1.2.49L6 14.93a3.75 3.75 0 0 0 3.5 6.63l8.5-4.5a3.74 3.74 0 0 0-.23-6.74z" fill="#ff0033"/>
                            <polygon points="10 14.65 15 12 10 9.35 10 14.65" fill="#ffffff"/>
                        </svg>
                        <span>Shorts</span>
                        ${topicLabel ? `<span class="ytm-shorts-shelf-topic">${escapeHtml(topicLabel)}</span>` : ''}
                    </div>
                    <button type="button" class="ytm-shorts-shelf-all-btn">View all ›</button>
                `;
                hdr.querySelector('.ytm-shorts-shelf-all-btn').addEventListener('click', () => {
                    openShortsMode(shortsItems, 0, topicLabel);
                });
                shelf.appendChild(hdr);

                const row = document.createElement('div');
                row.className = 'ytm-shorts-shelf-row';
                shortsItems.forEach((s, idx) => {
                    const card = document.createElement('button');
                    card.type = 'button';
                    card.className = 'ytm-short-shelf-card';
                    const thumb = s.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(s.videoId)}/oar2.jpg`;
                    card.innerHTML = `
                        <div class="ytm-short-shelf-thumb-wrap">
                            <img src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                            <span class="ytm-short-shelf-badge">⚡ Shorts</span>
                            ${s.views ? `<span class="ytm-short-shelf-views-pill">${escapeHtml(s.views)}</span>` : ''}
                        </div>
                        <div class="ytm-short-shelf-title">${escapeHtml(s.title || 'YouTube Short')}</div>
                        ${s.channel && s.channel !== 'YouTube Shorts' ? `<div class="ytm-short-shelf-sub">${escapeHtml(s.channel)}</div>` : ''}
                    `;
                    attachThumbnailFallback(card.querySelector('img'), s.videoId);
                    card.addEventListener('click', () => {
                        openShortsMode(shortsItems, idx, topicLabel);
                    });
                    row.appendChild(card);
                });
                shelf.appendChild(row);
                return shelf;
            };

            // Wire Shorts Controls, Wheel, Touch Swipe, Click-to-Pause, Keyboard & Scoped Player Events
            if (shortsVolBtn) {
                shortsVolBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    ytmShortsState.isMuted = !ytmShortsState.isMuted;
                    sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
                    syncShortsMuteBtn();
                });
            }
            if (shortsMoreBtn) {
                shortsMoreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openShortsOptionsSheet();
                });
            }
            if (shortsSheetBackdropEl) {
                shortsSheetBackdropEl.addEventListener('click', closeShortsOptionsSheet);
            }
            if (shortsPrevBtn) shortsPrevBtn.addEventListener('click', () => goToShortDelta(-1));
            if (shortsNextBtn) shortsNextBtn.addEventListener('click', () => goToShortDelta(1));
            if (shortsMobPrevBtn) shortsMobPrevBtn.addEventListener('click', () => goToShortDelta(-1));
            if (shortsMobNextBtn) shortsMobNextBtn.addEventListener('click', () => goToShortDelta(1));
            if (shortsNextPeekBtn) shortsNextPeekBtn.addEventListener('click', () => goToShortDelta(1));
            if (shortsSkipBtn) shortsSkipBtn.addEventListener('click', () => goToShortDelta(1));

            if (shortsLikeBtn) {
                shortsLikeBtn.addEventListener('click', () => {
                    const item = getActiveShortItem();
                    if (!item) return;
                    toggleFavorite({
                        id: `yt-${item.videoId}`,
                        videoId: item.videoId,
                        title: item.title || item.videoId,
                        channel: item.channel || 'YouTube Shorts',
                        category: 'Shorts',
                        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`
                    });
                    syncShortsActionButtons();
                });
            }
            if (shortsSaveBtn) {
                shortsSaveBtn.addEventListener('click', () => {
                    const item = getActiveShortItem();
                    if (!item) return;
                    toggleSaveTrack({
                        id: `yt-${item.videoId}`,
                        videoId: item.videoId,
                        title: item.title || item.videoId,
                        channel: item.channel || 'YouTube Shorts',
                        category: 'Shorts',
                        duration: 'Shorts',
                        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`
                    });
                    syncShortsActionButtons();
                });
            }
            if (shortsShareBtn) {
                shortsShareBtn.addEventListener('click', () => {
                    const item = getActiveShortItem();
                    if (!item) return;
                    shareSonoraTrack({
                        videoId: item.videoId,
                        title: item.title || 'Sonora Short'
                    });
                });
            }
            if (shortsFollowBtn) {
                shortsFollowBtn.addEventListener('click', () => {
                    const item = getActiveShortItem();
                    if (!item || !item.channel || item.channel === 'YouTube Shorts') return;
                    toggleFollowChannel(item.channel);
                    syncShortsActionButtons();
                });
            }
            if (shortsLoopBtn) {
                shortsLoopBtn.addEventListener('click', () => {
                    ytmShortsState.autoNext = !ytmShortsState.autoNext;
                    syncShortsActionButtons();
                    showToast(ytmShortsState.autoNext ? 'Auto-Next Short enabled ↓' : 'Loop current Short enabled 🔁');
                });
            }
            if (shortsHideBtn) {
                shortsHideBtn.addEventListener('click', () => {
                    const item = getActiveShortItem();
                    if (!item) return;
                    hideVideoId(item.videoId, item.title);
                    ytmShortsState.items.splice(ytmShortsState.index, 1);
                    if (ytmShortsState.index >= ytmShortsState.items.length) {
                        ytmShortsState.index = Math.max(0, ytmShortsState.items.length - 1);
                    }
                    renderCurrentShort(1);
                });
            }

            // Smooth Desktop Mouse-Wheel Switching (Debounced)
            if (shortsViewportEl) {
                let shortsWheelLockUntil = 0;
                shortsViewportEl.addEventListener('wheel', (e) => {
                    if (!ytmShortsState.active) return;
                    e.preventDefault();
                    const now = Date.now();
                    if (now < shortsWheelLockUntil) return;
                    if (Math.abs(e.deltaY) < 24) return;
                    shortsWheelLockUntil = now + 420;
                    goToShortDelta(e.deltaY > 0 ? 1 : -1);
                }, { passive: false });

                // Smooth Mobile Vertical Touch-Swipe + Single-Tap Play/Pause + Double-Tap Like
                let touchStartY = 0;
                let touchStartX = 0;
                let touchDragging = false;
                let touchMoved = false;
                let touchDeltaY = 0;
                let touchStartTarget = null;
                let lastShortTapAt = 0;
                let singleTapTimer = null;
                let feedbackTimer = null;

                const pulseShortFeedback = (symbol) => {
                    if (!shortsTapFeedbackEl) return;
                    clearTimeout(feedbackTimer);
                    shortsTapFeedbackEl.textContent = symbol;
                    shortsTapFeedbackEl.classList.add('is-showing');
                    feedbackTimer = setTimeout(() => {
                        if (shortsTapFeedbackEl) shortsTapFeedbackEl.classList.remove('is-showing');
                    }, 520);
                };

                const toggleShortPlayPause = () => {
                    if (ytmShortsState.clearScreen) {
                        setShortsClearScreen(false);
                        return;
                    }
                    if (!document.getElementById('sonora-shorts-iframe')) return;
                    if (ytmShortsState.isPlaying) {
                        sendShortsIframeCommand('pauseVideo');
                        ytmShortsState.isPlaying = false;
                        pulseShortFeedback('⏸');
                    } else {
                        if (!ytmShortsState.isMuted) sendShortsIframeCommand('unMute');
                        sendShortsIframeCommand('playVideo');
                        ytmShortsState.isPlaying = true;
                        pulseShortFeedback('▶');
                    }
                };

                // Desktop single-click Play/Pause & double-click Like directly on #ytm-shorts-gesture-layer
                if (shortsGestureLayerEl) {
                    let desktopClickTimer = null;
                    let lastDesktopClickAt = 0;
                    shortsGestureLayerEl.addEventListener('click', (e) => {
                        if (!ytmShortsState.active) return;
                        // Mobile touch already handled inside finishShortSwipe
                        if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
                        e.stopPropagation();
                        const now = Date.now();
                        if ((now - lastDesktopClickAt) < 260) {
                            clearTimeout(desktopClickTimer);
                            lastDesktopClickAt = 0;
                            const cur = getActiveShortItem();
                            if (cur && !STATE.favorites.includes(cur.videoId)) {
                                toggleFavorite({
                                    id: `yt-${cur.videoId}`,
                                    videoId: cur.videoId,
                                    title: cur.title || cur.videoId,
                                    channel: cur.channel || 'YouTube Shorts',
                                    category: 'Shorts',
                                    thumbnail: cur.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(cur.videoId)}/hqdefault.jpg`
                                });
                                syncShortsActionButtons();
                            }
                            pulseShortFeedback('❤️');
                        } else {
                            lastDesktopClickAt = now;
                            desktopClickTimer = setTimeout(() => {
                                toggleShortPlayPause();
                            }, 220);
                        }
                    });
                }

                shortsViewportEl.addEventListener('touchstart', (e) => {
                    if (!ytmShortsState.active || e.touches.length !== 1) return;
                    if (e.target.closest('button')) return;
                    touchStartY = e.touches[0].clientY;
                    touchStartX = e.touches[0].clientX;
                    touchDeltaY = 0;
                    touchMoved = false;
                    touchDragging = true;
                    touchStartTarget = e.target;
                    if (shortsStageInnerEl) shortsStageInnerEl.style.transition = 'none';
                }, { passive: true });

                shortsViewportEl.addEventListener('touchmove', (e) => {
                    if (!touchDragging || !ytmShortsState.active || e.touches.length !== 1) return;
                    const dy = e.touches[0].clientY - touchStartY;
                    const dx = e.touches[0].clientX - touchStartX;
                    if (Math.abs(dy) > 8 || Math.abs(dx) > 8) {
                        touchMoved = true;
                    }
                    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
                        if (e.cancelable) e.preventDefault();
                        touchDeltaY = dy;
                        const clamped = Math.max(-110, Math.min(110, dy * 0.48));
                        if (shortsStageInnerEl) shortsStageInnerEl.style.transform = `translateY(${clamped}px)`;
                    }
                }, { passive: false });

                const finishShortSwipe = () => {
                    if (!touchDragging) return;
                    touchDragging = false;
                    if (shortsStageInnerEl) {
                        shortsStageInnerEl.style.transition = '';
                        shortsStageInnerEl.style.transform = '';
                    }
                    if (touchDeltaY <= -40) {
                        goToShortDelta(1);
                    } else if (touchDeltaY >= 40) {
                        goToShortDelta(-1);
                    } else if (!touchMoved && shortsGestureLayerEl && touchStartTarget === shortsGestureLayerEl) {
                        const now = Date.now();
                        if ((now - lastShortTapAt) < 280) {
                            clearTimeout(singleTapTimer);
                            lastShortTapAt = 0;
                            const cur = getActiveShortItem();
                            if (cur && !STATE.favorites.includes(cur.videoId)) {
                                toggleFavorite({
                                    id: `yt-${cur.videoId}`,
                                    videoId: cur.videoId,
                                    title: cur.title || cur.videoId,
                                    channel: cur.channel || 'YouTube Shorts',
                                    category: 'Shorts',
                                    thumbnail: cur.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(cur.videoId)}/hqdefault.jpg`
                                });
                                syncShortsActionButtons();
                            }
                            pulseShortFeedback('❤️');
                        } else {
                            lastShortTapAt = now;
                            singleTapTimer = setTimeout(() => {
                                toggleShortPlayPause();
                            }, 240);
                        }
                    }
                    touchDeltaY = 0;
                    touchMoved = false;
                    touchStartTarget = null;
                };
                shortsViewportEl.addEventListener('touchend', finishShortSwipe, { passive: true });
                shortsViewportEl.addEventListener('touchcancel', finishShortSwipe, { passive: true });
            }

            // Keyboard Shortcuts for Shorts Mode (ArrowUp / ArrowDown / PageUp / PageDown / Space / Escape)
            document.addEventListener('keydown', (e) => {
                if (!ytmShortsState.active || !isYtmActive) return;
                const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
                if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
                if (e.key === 'ArrowDown' || e.key === 'PageDown') {
                    e.preventDefault();
                    goToShortDelta(1);
                } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
                    e.preventDefault();
                    goToShortDelta(-1);
                } else if (e.code === 'Space' || e.key === ' ') {
                    e.preventDefault();
                    if (ytmShortsState.isPlaying) {
                        sendShortsIframeCommand('pauseVideo');
                        ytmShortsState.isPlaying = false;
                    } else {
                        sendShortsIframeCommand('playVideo');
                        ytmShortsState.isPlaying = true;
                    }
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    if (shortsSheetOverlayEl && !shortsSheetOverlayEl.hasAttribute('hidden')) {
                        closeShortsOptionsSheet();
                    } else if (ytmShortsState.clearScreen) {
                        setShortsClearScreen(false);
                    } else {
                        exitShortsMode('home');
                    }
                } else if (e.key === 'm' || e.key === 'M') {
                    e.preventDefault();
                    ytmShortsState.isMuted = !ytmShortsState.isMuted;
                    sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
                    syncShortsMuteBtn();
                }
            });

            const handleShortPlaybackEnded = () => {
                if (!ytmShortsState.active) return;
                const curVid = ytmShortsState.currentVideoId;
                if (!curVid || ytmShortsState.lastEndedVid === curVid) return;
                ytmShortsState.lastEndedVid = curVid;
                if (ytmShortsState.autoNext) {
                    goToShortDelta(1);
                } else {
                    ytmShortsState.lastEndedVid = '';
                    sendShortsIframeCommand('seekTo', [0, true]);
                    sendShortsIframeCommand('playVideo');
                }
            };

            // Isolated postMessage Listener for #sonora-shorts-iframe (Auto-Next, Loop, PlayState & Unavailable handling)
            const SHORTS_ALLOWED_ORIGINS = new Set(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
            window.addEventListener('message', (event) => {
                if (!ytmShortsState.active) return;
                if (!event.origin || !SHORTS_ALLOWED_ORIGINS.has(event.origin)) return;
                const sFrame = document.getElementById('sonora-shorts-iframe');
                if (!sFrame || event.source !== sFrame.contentWindow) return;
                try {
                    const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                    if (!data) return;
                    if (data.event === 'onReady') {
                        ytmShortsState.iframeReady = true;
                        ytmShortsState.isPlaying = true;
                        sendShortsIframeCommand(ytmShortsState.isMuted ? 'mute' : 'unMute');
                        if (ytmShortsState.playbackRate !== 1) {
                            sendShortsIframeCommand('setPlaybackRate', [ytmShortsState.playbackRate]);
                        }
                        if (ytmShortsState.captionsOn) {
                            sendShortsIframeCommand('loadModule', ['captions']);
                        }
                        sendShortsIframeCommand('playVideo');
                    } else if (data.event === 'onStateChange') {
                        if (data.info === 1) {
                            ytmShortsState.isPlaying = true;
                        } else if (data.info === 2) {
                            ytmShortsState.isPlaying = false;
                        } else if (data.info === 0) {
                            handleShortPlaybackEnded();
                        }
                    } else if (data.event === 'infoDelivery' && data.info) {
                        if (data.info.playerState === 1) {
                            ytmShortsState.isPlaying = true;
                        } else if (data.info.playerState === 2) {
                            ytmShortsState.isPlaying = false;
                        } else if (data.info.playerState === 0) {
                            handleShortPlaybackEnded();
                        }
                        if (typeof data.info.duration === 'number' && data.info.duration > 0) {
                            ytmShortsState.shortDuration = data.info.duration;
                        }
                        if (typeof data.info.currentTime === 'number' && ytmShortsState.shortDuration > 0 && shortsHairlineFillEl) {
                            const pct = Math.min(100, Math.max(0, (data.info.currentTime / ytmShortsState.shortDuration) * 100));
                            shortsHairlineFillEl.style.width = `${pct.toFixed(1)}%`;
                        }
                        if (
                            typeof data.info.currentTime === 'number' &&
                            ytmShortsState.shortDuration > 3 &&
                            data.info.currentTime >= ytmShortsState.shortDuration - 0.55
                        ) {
                            handleShortPlaybackEnded();
                        }
                        if (data.info.videoData && data.info.videoData.author) {
                            const cur = getActiveShortItem();
                            if (cur && (!cur.channel || cur.channel === 'YouTube Shorts')) {
                                cur.channel = data.info.videoData.author;
                                if (shortsChannelEl) shortsChannelEl.textContent = cur.channel;
                                if (shortsAvatarEl) shortsAvatarEl.textContent = (cur.channel.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
                                syncShortsActionButtons();
                            }
                        }
                    } else if (data.event === 'onError' || (data.event === 'infoDelivery' && data.info && typeof data.info.errorCode === 'number')) {
                        const code = data.event === 'onError' ? data.info : (data.info && data.info.errorCode);
                        if ([2, 5, 100, 101, 150].includes(Number(code))) {
                            ytmShortsState.iframeReady = false;
                            if (shortsUnavailEl) shortsUnavailEl.removeAttribute('hidden');
                        }
                    }
                } catch {}
            });

            const loadYtmCategoryFeed = async (cat, force = false, page = 1) => {
                if (!SONORA_YT_API_BASE) return;
                if (!ytmCategoryFeeds[cat]) {
                    ytmCategoryFeeds[cat] = { items: [], trending: [], loading: false, loadingMore: false, fetchedAt: 0, region: '', page: 1, hasMore: false };
                }
                const slot = ytmCategoryFeeds[cat];
                const isMore = page > 1;
                if (isMore ? slot.loadingMore : slot.loading) return;
                // Instant 0ms Home paint from localStorage on mobile data, then background refresh if stale
                if (!isMore && !force && cat === 'home' && !slot.items.length) {
                    try {
                        const savedHome = JSON.parse(localStorage.getItem(YTM_HOME_CACHE_KEY) || 'null');
                        if (savedHome && Array.isArray(savedHome.items) && savedHome.items.length) {
                            slot.items = savedHome.items;
                            slot.hasMore = Boolean(savedHome.hasMore);
                            slot.region = savedHome.region || '';
                            slot.fetchedAt = savedHome.ts || 0;
                            if (Array.isArray(savedHome.trending) && savedHome.trending.length) {
                                slot.trending = savedHome.trending;
                                ytmTrendingState.items = savedHome.trending;
                                ytmTrendingState.region = savedHome.region || ytmTrendingState.region;
                                ytmTrendingState.fetchedAt = savedHome.ts || 0;
                            }
                            if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();
                            if ((Date.now() - (savedHome.ts || 0)) < YTM_TRENDING_TTL_MS) {
                                return;
                            }
                        }
                    } catch {}
                }
                if (!isMore && !force && slot.fetchedAt && (Date.now() - slot.fetchedAt) < YTM_TRENDING_TTL_MS && slot.items.length) {
                    return;
                }
                if (isMore) slot.loadingMore = true;
                else slot.loading = true;
                if (isYtmActive && currentSection === cat && !ytmSearchQuery) renderYtmView();
                const res = await fetchLiveYouTubeFeed(cat, force, page);
                if (isMore) slot.loadingMore = false;
                else slot.loading = false;
                if (!isMore) slot.fetchedAt = Date.now();
                if (res && Array.isArray(res.items) && res.items.length) {
                    if (isMore) {
                        const existingIds = new Set(slot.items.map(x => x && x.videoId));
                        const uniqueNew = res.items.filter(x => x && x.videoId && !existingIds.has(x.videoId));
                        slot.items = [...slot.items, ...uniqueNew];
                    } else {
                        slot.items = res.items;
                    }
                    slot.page = res.page || page;
                    slot.hasMore = Boolean(res.hasMore);
                    slot.region = res.region || slot.region;
                } else if (isMore) {
                    slot.hasMore = false;
                }
                if (!isMore && cat === 'home' && res && Array.isArray(res.trending) && res.trending.length) {
                    slot.trending = res.trending;
                    ytmTrendingState.items = res.trending;
                    ytmTrendingState.region = res.region || ytmTrendingState.region;
                    ytmTrendingState.fetchedAt = Date.now();
                }
                if (!isMore && cat === 'home' && slot.items.length) {
                    try {
                        localStorage.setItem(YTM_HOME_CACHE_KEY, JSON.stringify({
                            ts: Date.now(),
                            region: slot.region,
                            hasMore: slot.hasMore,
                            trending: (slot.trending || []).slice(0, 12),
                            items: slot.items.slice(0, 40)
                        }));
                    } catch {}
                }
                if (isYtmActive && currentSection === cat && !ytmSearchQuery) renderYtmView();
            };

            const loadYtmTrending = async (force = false) => {
                if (!SONORA_YT_API_BASE || ytmTrendingState.loading) return;
                if (!force && ytmTrendingState.fetchedAt && (Date.now() - ytmTrendingState.fetchedAt) < YTM_TRENDING_TTL_MS && ytmTrendingState.items.length) {
                    return;
                }
                ytmTrendingState.loading = true;
                if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();
                const res = await fetchLiveYouTubeTrending(force);
                ytmTrendingState.loading = false;
                ytmTrendingState.fetchedAt = Date.now();
                if (res && Array.isArray(res.items) && res.items.length) {
                    ytmTrendingState.items = res.items;
                    ytmTrendingState.region = res.region || ytmTrendingState.region;
                }
                if (isYtmActive && currentSection === 'home' && !ytmSearchQuery) renderYtmView();
            };

            const renderYtmTrendingSection = () => {
                if (!SONORA_YT_API_BASE) return;
                const stale = !ytmTrendingState.fetchedAt || (Date.now() - ytmTrendingState.fetchedAt) >= YTM_TRENDING_TTL_MS;
                if (stale && !ytmTrendingState.loading) {
                    loadYtmTrending(false);
                }
                if (!ytmTrendingState.loading && !ytmTrendingState.items.length) return;

                const section = document.createElement('section');
                section.className = 'ytm-trending-section';
                section.id = 'ytm-trending-section';

                const header = document.createElement('div');
                header.className = 'ytm-trending-header';
                const regionBadge = ytmTrendingState.region ? `<span class="ytm-trending-region">${escapeHtml(ytmTrendingState.region)}</span>` : '';
                header.innerHTML = `
                    <div class="ytm-trending-title-wrap">
                        <span class="ytm-trending-title">🔥 Trending Now</span>
                        ${regionBadge}
                    </div>
                    <button type="button" class="ytm-trending-refresh" title="Refresh Trending" aria-label="Refresh Trending">↻</button>
                `;
                header.querySelector('.ytm-trending-refresh').addEventListener('click', () => {
                    loadYtmTrending(true);
                    showToast('Refreshing trending videos…');
                });
                section.appendChild(header);

                const strip = document.createElement('div');
                strip.className = 'ytm-trending-strip';

                if (ytmTrendingState.loading && !ytmTrendingState.items.length) {
                    for (let i = 0; i < 4; i++) {
                        const sk = document.createElement('div');
                        sk.className = 'ytm-trending-card ytm-trending-skeleton';
                        sk.innerHTML = `<div class="ytm-trending-thumb-wrap"></div><div class="ytm-trending-meta"><div class="ytm-sk-line"></div><div class="ytm-sk-line short"></div></div>`;
                        strip.appendChild(sk);
                    }
                } else {
                    ytmTrendingState.items.forEach(yt => {
                        const track = {
                            id: `yt-${yt.videoId}`,
                            videoId: yt.videoId,
                            title: yt.title || `YouTube Video (${yt.videoId})`,
                            category: yt.channel || 'Trending',
                            channel: yt.channel || 'YouTube',
                            duration: yt.duration || '',
                            thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                        };
                        const isFav = STATE.favorites.includes(track.videoId);
                        const isSaved = STATE.items.some(i => i.videoId === track.videoId);
                        const isPlaying = STATE.activeVideoId === track.videoId;
                        const card = document.createElement('article');
                        card.className = `ytm-trending-card${isPlaying ? ' playing' : ''}`;
                        card.innerHTML = `
                            <div class="ytm-trending-thumb-wrap">
                                <img src="${escapeHtml(track.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                                ${track.duration ? `<span class="ytm-trending-dur">${escapeHtml(track.duration)}</span>` : ''}
                            </div>
                            <div class="ytm-trending-meta">
                                <div class="ytm-trending-name">${escapeHtml(track.title)}</div>
                                <div class="ytm-trending-sub">${escapeHtml(track.channel)}</div>
                            </div>
                            <div class="ytm-trending-actions">
                                <button type="button" class="ytm-tr-act-btn ytm-tr-like${isFav ? ' is-active-like' : ''}" title="${isFav ? 'Unlike' : 'Like'}">${YT_ICONS.like(isFav)}</button>
                                <button type="button" class="ytm-tr-act-btn ytm-tr-save${isSaved ? ' is-active-save' : ''}" title="${isSaved ? 'Saved in Watch Later' : 'Save to Watch Later'}">${YT_ICONS.watchLater(isSaved)}</button>
                                <button type="button" class="ytm-tr-act-btn ytm-tr-queue" title="Add to Queue">${YT_ICONS.queue()}</button>
                            </div>
                        `;
                        attachThumbnailFallback(card.querySelector('img'), track.videoId);
                        card.addEventListener('click', (e) => {
                            if (e.target.closest('.ytm-trending-actions')) return;
                            selectAndPlayInYtm(track, false);
                        });
                        card.querySelector('.ytm-tr-like').addEventListener('click', (e) => {
                            e.stopPropagation();
                            toggleFavorite(track);
                        });
                        card.querySelector('.ytm-tr-save').addEventListener('click', (e) => {
                            e.stopPropagation();
                            toggleSaveTrack(track);
                        });
                        card.querySelector('.ytm-tr-queue').addEventListener('click', (e) => {
                            e.stopPropagation();
                            addToQueue(track);
                        });
                        strip.appendChild(card);
                    });
                }

                section.appendChild(strip);
                feedEl.appendChild(section);
            };

            const restorePlayerToPane = () => {
                if (DOM.playerContainer && DOM.playerPane && DOM.playerContainer.parentElement !== DOM.playerPane) {
                    const deck = DOM.audioDeck;
                    if (deck && deck.parentElement === DOM.playerPane) {
                        DOM.playerPane.insertBefore(DOM.playerContainer, deck);
                    } else {
                        DOM.playerPane.appendChild(DOM.playerContainer);
                    }
                }
            };

            const mountPlayerToYtm = () => {
                if (!DOM.playerContainer || !playerSlot || !playerWrap) return;
                const hasVideo = Boolean(STATE.activeVideoId || STATE.activeTrack);
                if (hasVideo) {
                    if (DOM.playerContainer.parentElement !== playerSlot) {
                        playerSlot.appendChild(DOM.playerContainer);
                    }
                    playerWrap.removeAttribute('hidden');
                    if (isWatchMode && typeof window._wakeSonoraFsControls === 'function') {
                        window._wakeSonoraFsControls();
                    }
                } else {
                    playerWrap.setAttribute('hidden', '');
                }
            };

            const updateNowPlayingBar = () => {
                const track = STATE.activeTrack;
                const vid = (track && track.videoId) || STATE.activeVideoId;
                const npAvatar = document.getElementById('ytm-np-avatar');
                const npInfoStats = document.getElementById('ytm-np-info-stats');
                const chLabel = track ? (getTrackChannelName(track) || track.category || 'Sonora Ad-Free') : 'Sonora Ad-Free';
                if (npTitle) npTitle.textContent = (track && track.title) ? track.title : 'Select a video to play';
                if (npSub) npSub.textContent = chLabel;
                if (npAvatar) {
                    npAvatar.textContent = (chLabel.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
                }
                if (npInfoStats) {
                    const statBits = [];
                    if (track && track.views) statBits.push(track.views);
                    if (track && track.published) statBits.push(track.published);
                    if (track && track.category && track.category.toLowerCase() !== chLabel.toLowerCase()) statBits.push(track.category);
                    npInfoStats.textContent = statBits.length
                        ? `${statBits.join('  ·  ')}  ·  Ad-Free`
                        : 'Sonora Ad-Free Player · Privacy-Enhanced Embed';
                }
                if (npLikeBtn && vid) {
                    const isFav = STATE.favorites.includes(vid);
                    npLikeBtn.classList.toggle('is-liked', isFav);
                    npLikeBtn.setAttribute('aria-pressed', String(isFav));
                }
                if (npSaveBtn && vid) {
                    const isSaved = STATE.items.some(i => i.videoId === vid);
                    npSaveBtn.classList.toggle('is-saved', isSaved);
                    npSaveBtn.setAttribute('aria-pressed', String(isSaved));
                }
                if (npFollowBtn) {
                    const ch = getTrackChannelName(track);
                    if (ch) {
                        const followed = isChannelFollowed(ch);
                        npFollowBtn.hidden = false;
                        npFollowBtn.textContent = followed ? '✓ Following' : '+ Follow';
                        npFollowBtn.classList.toggle('is-following', followed);
                        npFollowBtn.title = followed ? `Unfollow ${ch}` : `Follow ${ch}`;
                    } else {
                        npFollowBtn.hidden = true;
                    }
                }
            };

            const YTM_HIDDEN_CHANNELS_KEY = 'sonora-ytm-hidden-channels-v1';

            const getHiddenChannels = () => {
                try {
                    const arr = JSON.parse(localStorage.getItem(YTM_HIDDEN_CHANNELS_KEY) || '[]');
                    return new Set(Array.isArray(arr) ? arr.map(c => String(c).toLowerCase()) : []);
                } catch {
                    return new Set();
                }
            };

            const unhideChannelName = (channelName) => {
                const clean = String(channelName || '').trim();
                if (!clean) return;
                const set = getHiddenChannels();
                set.delete(clean.toLowerCase());
                try { localStorage.setItem(YTM_HIDDEN_CHANNELS_KEY, JSON.stringify(Array.from(set))); } catch {}
                showToast(`Restored ${clean}`);
                renderYtmView();
            };

            const hideChannelName = (channelName) => {
                const clean = String(channelName || '').trim();
                if (!clean) return;
                const set = getHiddenChannels();
                set.add(clean.toLowerCase());
                const trimmed = Array.from(set).slice(-100);
                try { localStorage.setItem(YTM_HIDDEN_CHANNELS_KEY, JSON.stringify(trimmed)); } catch {}
                showToast(`Won't recommend ${clean}`, {
                    actionLabel: 'Undo',
                    onAction: () => unhideChannelName(clean),
                    duration: 5500
                });
                renderYtmView();
            };

            const closeYtmCardMenu = () => {
                const existing = document.getElementById('ytm-card-menu-backdrop');
                if (existing) existing.remove();
            };

            const openYtmCardMenu = (track) => {
                closeYtmCardMenu();
                if (!track || !track.videoId) return;
                const chName = getTrackChannelName(track);
                const isFollowed = chName ? isChannelFollowed(chName) : false;
                const isSaved = STATE.items.some(i => i.videoId === track.videoId);
                const isInQueue = currentSection === 'queue';

                const backdrop = document.createElement('div');
                backdrop.className = 'ytm-card-menu-backdrop';
                backdrop.id = 'ytm-card-menu-backdrop';

                const menu = document.createElement('div');
                menu.className = 'ytm-card-menu-popup';
                menu.setAttribute('role', 'menu');

                const menuRows = [
                    {
                        label: 'Play next in queue',
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h13"/><path d="M3 12h9"/><path d="M3 18h9"/><polygon points="16 12 21 15 16 18 16 12" fill="currentColor" stroke="none"/></svg>',
                        action: () => {
                            STATE.queue = (STATE.queue || []).filter(q => q && q.videoId !== track.videoId);
                            STATE.queue.unshift({ ...track });
                            saveState();
                            renderAll();
                            showToast('Playing next in queue ⏭');
                        }
                    },
                    isInQueue
                        ? {
                            label: 'Remove from queue',
                            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
                            action: () => {
                                STATE.queue = (STATE.queue || []).filter(q => q && q.videoId !== track.videoId);
                                saveState();
                                renderAll();
                                showToast('Removed from queue');
                            }
                        }
                        : {
                            label: 'Play last in queue',
                            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h14"/><path d="M3 12h14"/><path d="M3 18h8"/><path d="M16 15l4 3-4 3v-6z" fill="currentColor" stroke="none"/></svg>',
                            action: () => addToQueue(track)
                        },
                    ...(chName ? [{
                        label: isFollowed ? `Unfollow ${chName}` : `Follow ${chName}`,
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>',
                        action: () => toggleFollowChannel(chName)
                    }] : []),
                    {
                        label: isSaved ? 'Remove from Saved' : 'Save to Watch Later',
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
                        action: () => toggleSaveTrack(track)
                    },
                    {
                        label: 'Save to playlist',
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
                        action: () => addTrackToCustomPlaylist(track)
                    },
                    {
                        label: 'Share',
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
                        action: () => shareSonoraTrack(track)
                    },
                    {
                        label: 'Not interested',
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/></svg>',
                        action: () => hideVideoId(track.videoId)
                    },
                    ...(chName ? [{
                        label: "Don't recommend channel",
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.3 3.6-6 8-6"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="21" y1="15" x2="15" y2="21"/></svg>',
                        action: () => hideChannelName(chName)
                    }] : [])
                ];

                menuRows.forEach(item => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'ytm-card-menu-item';
                    btn.setAttribute('role', 'menuitem');
                    btn.innerHTML = `<span class="ytm-card-menu-icon">${item.icon}</span><span class="ytm-card-menu-label">${escapeHtml(item.label)}</span>`;
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        closeYtmCardMenu();
                        item.action();
                    });
                    menu.appendChild(btn);
                });

                backdrop.appendChild(menu);
                backdrop.addEventListener('click', (e) => {
                    if (e.target === backdrop) closeYtmCardMenu();
                });
                document.body.appendChild(backdrop);
            };

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeYtmCardMenu();
            });

            const setSection = (sec) => {
                if (sec === 'shorts') {
                    openShortsMode();
                    return;
                }
                if (ytmShortsState.active) {
                    exitShortsMode(sec, true);
                }
                currentSection = sec;
                shell.classList.remove('is-scroll-chrome-hidden');
                if (topTabsEl) {
                    topTabsEl.querySelectorAll('.ytm-top-tab').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.ytmTab === sec);
                    });
                }
                if (bottomNavEl) {
                    bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(btn => {
                        btn.classList.toggle('active', btn.dataset.ytmNav === sec);
                    });
                }
                renderYtmView();
            };

            const createYtmVideoCard = (track) => {
                const card = document.createElement('article');
                const isPlaying = STATE.activeVideoId === track.videoId;
                card.className = `ytm-video-card${isPlaying ? ' is-playing' : ''}`;

                const thumbUrl = getPrimaryThumbnail(track);
                const catLabel = track.category || track._libName || 'Sonora';
                const chName = getTrackChannelName(track);
                const displayChannel = track.channel || chName || catLabel;
                const initial = (displayChannel.replace(/[^\w\u0900-\u097F]/g, '').charAt(0) || 'S').toUpperCase();
                const isFav = STATE.favorites.includes(track.videoId);
                const isSaved = STATE.items.some(i => i.videoId === track.videoId);
                const isPlCard = Boolean(track.isPlaylist && track.playlistId);

                const statsParts = [];
                if (track.views) statsParts.push(track.views);
                if (track.published) statsParts.push(track.published);
                if (!statsParts.length && isPlCard) statsParts.push(track.videoCount || 'Full Playlist');
                if (!statsParts.length && catLabel && catLabel.toLowerCase() !== displayChannel.toLowerCase()) {
                    statsParts.push(catLabel);
                }
                const statsLine = statsParts.join('  ·  ');

                card.innerHTML = `
                    <div class="ytm-thumb-box">
                        <img class="ytm-thumb-img" src="${escapeHtml(thumbUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                        ${track.playlistIndex ? `<span class="ytm-pl-index-badge">#${track.playlistIndex}</span>` : ''}
                        ${isPlCard
                            ? `<span class="ytm-duration-badge yt-live-pl-badge">📚 ${escapeHtml(track.videoCount || 'Playlist')}</span>`
                            : `<span class="ytm-duration-badge">${isPlaying ? '▶ Playing' : (track.duration ? escapeHtml(track.duration) : '▶ Watch')}</span>`}
                    </div>
                    <div class="ytm-card-details">
                        <div class="ytm-card-title">${escapeHtml(track.title || 'Untitled Video')}</div>
                        <div class="ytm-card-footer-row">
                            <div class="ytm-card-author-wrap">
                                <span class="ytm-avatar">${escapeHtml(initial)}</span>
                                <div class="ytm-card-channel-col">
                                    <div class="ytm-card-channel-name">${escapeHtml(displayChannel)}</div>
                                    ${statsLine ? `<div class="ytm-card-stats">▷ ${escapeHtml(statsLine)}</div>` : ''}
                                </div>
                            </div>
                            <div class="ytm-card-actions ytm-card-actions-min">
                                <button type="button" class="ytm-card-svg-btn ytm-act-like${isFav ? ' is-active-like' : ''}" title="${isFav ? 'Unlike' : 'Like'}" aria-label="Like">
                                    <svg viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>
                                </button>
                                <button type="button" class="ytm-card-svg-btn ytm-act-save${isSaved ? ' is-active-save' : ''}" title="${isSaved ? 'Saved in Watch Later' : 'Save to Watch Later'}" aria-label="Watch Later">
                                    ${YT_ICONS.watchLater(isSaved)}
                                </button>
                                <button type="button" class="ytm-card-svg-btn ytm-act-more" title="More options" aria-label="More options">
                                    <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
                                </button>
                            </div>
                        </div>
                    </div>
                `;

                const imgEl = card.querySelector('.ytm-thumb-img');
                attachThumbnailFallback(imgEl, track.videoId);

                card.addEventListener('click', (e) => {
                    if (e.target.closest('.ytm-card-actions')) return;
                    selectAndPlayInYtm(track, false);
                });

                card.querySelector('.ytm-act-like').addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleFavorite(track);
                });

                card.querySelector('.ytm-act-save').addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleSaveTrack(track);
                });

                card.querySelector('.ytm-act-more').addEventListener('click', (e) => {
                    e.stopPropagation();
                    openYtmCardMenu(track);
                });

                return card;
            };

            const renderMoreSection = () => {
                if (libChipsEl) libChipsEl.setAttribute('hidden', '');
                feedEl.innerHTML = '';
                const list = document.createElement('div');
                list.className = 'ytm-more-list';

                const hiddenCount = getHiddenVideos().size + getHiddenChannels().size;
                const items = [
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
                        label: 'Library (All Tracks)',
                        action: () => openLibSideDrawer()
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h14"/><path d="M3 12h14"/><path d="M3 18h8"/><polygon points="16 15 21 18 16 21 16 15" fill="currentColor" stroke="none"/></svg>',
                        label: `Queue${(STATE.queue && STATE.queue.length) ? ` (${STATE.queue.length})` : ''}`,
                        action: () => setSection('queue')
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><polyline points="12 7 12 12 15.5 14"/></svg>',
                        label: 'Watch History',
                        action: () => setSection('history')
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/></svg>',
                        label: `Blocked & Hidden${hiddenCount ? ` (${hiddenCount})` : ''}`,
                        action: () => renderBlockedManager()
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
                        label: 'Privacy & Security Info',
                        action: () => renderPrivacySecurityInfo()
                    },
                    { divider: true },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
                        label: 'Share Current Video',
                        action: () => shareActiveTrack()
                    },
                    {
                        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
                        label: 'Switch to Audio Only Mode',
                        action: () => { exitYtm(); setExperienceMode('audio'); }
                    }
                ];

                items.forEach(item => {
                    if (item.divider) {
                        const hr = document.createElement('div');
                        hr.className = 'ytm-more-divider';
                        list.appendChild(hr);
                        return;
                    }
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'ytm-more-item';
                    btn.innerHTML = `<span class="ytm-more-icon">${item.icon}</span><span>${escapeHtml(item.label)}</span>`;
                    btn.addEventListener('click', item.action);
                    list.appendChild(btn);
                });

                feedEl.appendChild(list);
            };

            const renderBlockedManager = () => {
                if (libChipsEl) libChipsEl.setAttribute('hidden', '');
                feedEl.innerHTML = '';
                const wrap = document.createElement('div');
                wrap.className = 'ytm-blocked-section';

                const hiddenVids = Array.from(getHiddenVideos());
                const hiddenChs = Array.from(getHiddenChannels());

                const hdr = document.createElement('div');
                hdr.className = 'ytm-blocked-hdr';
                hdr.innerHTML = `<span>🚫 Blocked & Hidden (${hiddenVids.length + hiddenChs.length})</span>`;
                if (hiddenVids.length || hiddenChs.length) {
                    const clearAll = document.createElement('button');
                    clearAll.type = 'button';
                    clearAll.className = 'ytm-blocked-undo-btn';
                    clearAll.textContent = 'Restore All';
                    clearAll.addEventListener('click', () => {
                        try {
                            localStorage.removeItem(YTM_HIDDEN_KEY);
                            localStorage.removeItem(YTM_HIDDEN_CHANNELS_KEY);
                        } catch {}
                        showToast('All hidden videos & channels restored');
                        renderBlockedManager();
                    });
                    hdr.appendChild(clearAll);
                }
                wrap.appendChild(hdr);

                if (!hiddenChs.length && !hiddenVids.length) {
                    const empty = document.createElement('div');
                    empty.className = 'ytm-empty-state';
                    empty.textContent = 'No blocked channels or hidden videos. Note: hidden items still appear if you search for them directly.';
                    wrap.appendChild(empty);
                } else {
                    hiddenChs.forEach(ch => {
                        const row = document.createElement('div');
                        row.className = 'ytm-blocked-row';
                        row.innerHTML = `<span>Channel: <strong>${escapeHtml(ch)}</strong></span><button type="button" class="ytm-blocked-undo-btn">Undo</button>`;
                        row.querySelector('.ytm-blocked-undo-btn').addEventListener('click', () => {
                            unhideChannelName(ch);
                            renderBlockedManager();
                        });
                        wrap.appendChild(row);
                    });
                    hiddenVids.forEach(vid => {
                        const row = document.createElement('div');
                        row.className = 'ytm-blocked-row';
                        row.innerHTML = `<span>Hidden video: <strong>${escapeHtml(vid)}</strong></span><button type="button" class="ytm-blocked-undo-btn">Undo</button>`;
                        row.querySelector('.ytm-blocked-undo-btn').addEventListener('click', () => {
                            unhideVideoId(vid);
                            renderBlockedManager();
                        });
                        wrap.appendChild(row);
                    });
                }

                feedEl.appendChild(wrap);
            };

            const renderPrivacySecurityInfo = () => {
                if (libChipsEl) libChipsEl.setAttribute('hidden', '');
                feedEl.innerHTML = '';
                const wrap = document.createElement('div');
                wrap.className = 'ytm-blocked-section';
                wrap.innerHTML = `
                    <div class="ytm-blocked-hdr"><span>Privacy &amp; Security Guarantee</span></div>
                    <div class="ytm-blocked-row"><span><strong>Official Google Player Only:</strong> Uses YouTube's official privacy-enhanced embedded player, never third-party ad-injection proxies.</span></div>
                    <div class="ytm-blocked-row"><span><strong>Sandboxed Video Frame:</strong> The player is strictly sandboxed — it cannot open pop-up tabs, redirect your browser, or read your data.</span></div>
                    <div class="ytm-blocked-row"><span><strong>100% On-Device Data:</strong> No login, email, password, or server database. Likes, Watch Later, History, and Queue stay strictly inside your browser.</span></div>
                    <div class="ytm-blocked-row"><span><strong>Zero Device Permissions:</strong> Camera, microphone, GPS location, and payments are explicitly blocked by browser security headers.</span></div>
                `;
                feedEl.appendChild(wrap);
            };

            const renderLibChips = () => {
                if (!libChipsEl) return;
                libChipsEl.setAttribute('hidden', '');
            };

            const renderYtmView = () => {
                if (!isYtmActive) return;
                if (ytmShortsState && ytmShortsState.active) {
                    syncShortsActionButtons();
                    return;
                }
                shell.classList.toggle('has-active-player', Boolean(STATE.activeVideoId || STATE.activeTrack));
                mountPlayerToYtm();
                updateNowPlayingBar();
                syncYtmMiniPlayer();
                if (libSideOverlay && !libSideOverlay.hasAttribute('hidden')) {
                    renderLibSideList();
                }

                if (currentSection === 'more' && !ytmSearchQuery) {
                    renderMoreSection();
                    return;
                }

                if (currentSection === 'privacy' && !ytmSearchQuery) {
                    renderPrivacySecurityInfo();
                    return;
                }

                renderLibChips();
                feedEl.innerHTML = '';

                if (ytmSearchQuery) {
                    const filterBar = document.createElement('div');
                    filterBar.className = 'ytm-search-filters';
                    filterBar.id = 'ytm-search-filters';
                    [
                        { id: 'all', label: 'All' },
                        { id: 'playlists', label: '📚 Playlists' },
                        { id: 'videos', label: '🎬 Videos' },
                        { id: 'latest', label: '🕒 Latest' }
                    ].forEach(f => {
                        const chip = document.createElement('button');
                        chip.type = 'button';
                        chip.className = `ytm-search-filter-chip${ytmSearchFilter === f.id ? ' active' : ''}`;
                        chip.dataset.searchFilter = f.id;
                        chip.textContent = f.label;
                        chip.addEventListener('click', async () => {
                            if (ytmSearchFilter === f.id) return;
                            ytmSearchFilter = f.id;
                            STATE.liveSearchResults = { query: ytmSearchQuery, filter: f.id, page: 1, items: [], loading: true };
                            renderYtmView();
                            const liveItems = await fetchLiveYouTubeSearch(ytmSearchQuery, 1, f.id === 'latest' ? 'date' : '', f.id);
                            STATE.liveSearchResults = { query: ytmSearchQuery, filter: f.id, page: 1, items: liveItems, loading: false };
                            renderYtmView();
                        });
                        filterBar.appendChild(chip);
                    });
                    feedEl.appendChild(filterBar);

                    const liveState = STATE.liveSearchResults && STATE.liveSearchResults.query === ytmSearchQuery
                        ? STATE.liveSearchResults
                        : null;
                    if (liveState && liveState.loading) {
                        const hdr = document.createElement('div');
                        hdr.className = 'yt-live-header';
                        hdr.innerHTML = '<span>⚡ Searching YouTube…</span>';
                        feedEl.appendChild(hdr);
                        feedEl.appendChild(createLiveSkeletonGrid(6));
                    } else if (liveState && liveState.items.length) {
                        const hdr = document.createElement('div');
                        hdr.className = 'yt-live-header';
                        hdr.innerHTML = `<span>▶ YouTube Results (${liveState.items.length})</span>`;
                        feedEl.appendChild(hdr);
                        const searchShorts = (ytmSearchFilter === 'all' && Array.isArray(liveState.shorts))
                            ? liveState.shorts.filter(s => s && s.videoId && !getHiddenVideos().has(s.videoId))
                            : [];
                        if (searchShorts.length && liveState.items.length > 2) {
                            const topPart = liveState.items.slice(0, 3);
                            const restPart = liveState.items.slice(3);
                            feedEl.appendChild(createLiveThumbnailGrid3(topPart, (track) => {
                                selectAndPlayInYtm(track, true);
                            }));
                            const searchShortsShelf = createYtmShortsShelfEl(searchShorts, ytmSearchQuery);
                            searchShortsShelf.id = 'ytm-search-shorts-shelf';
                            feedEl.appendChild(searchShortsShelf);
                            if (restPart.length) {
                                feedEl.appendChild(createLiveThumbnailGrid3(restPart, (track) => {
                                    selectAndPlayInYtm(track, true);
                                }));
                            }
                        } else {
                            feedEl.appendChild(createLiveThumbnailGrid3(liveState.items, (track) => {
                                selectAndPlayInYtm(track, true);
                            }));
                            if (searchShorts.length) {
                                const searchShortsShelf = createYtmShortsShelfEl(searchShorts, ytmSearchQuery);
                                searchShortsShelf.id = 'ytm-search-shorts-shelf';
                                feedEl.appendChild(searchShortsShelf);
                            }
                        }
                        const curPage = liveState.page || 1;
                        if (curPage < 4 && ytmSearchFilter === 'all') {
                            const moreWrap = document.createElement('div');
                            moreWrap.className = 'ytm-load-more-wrap';
                            const moreBtn = document.createElement('button');
                            moreBtn.type = 'button';
                            moreBtn.className = 'ytm-load-more-btn';
                            moreBtn.id = 'ytm-load-more-btn';
                            moreBtn.textContent = liveState.loadingMore ? 'Loading more videos…' : 'Load More Results';
                            moreBtn.disabled = Boolean(liveState.loadingMore);
                            moreBtn.addEventListener('click', async () => {
                                if (STATE.liveSearchResults.loadingMore) return;
                                const nextPage = (STATE.liveSearchResults.page || 1) + 1;
                                STATE.liveSearchResults.loadingMore = true;
                                renderYtmView();
                                const moreItems = await fetchLiveYouTubeSearch(ytmSearchQuery, nextPage, '', ytmSearchFilter);
                                const existingIds = new Set((STATE.liveSearchResults.items || []).map(x => x && (x.isPlaylist ? `pl:${x.playlistId}` : x.videoId)));
                                const uniqueNew = (moreItems || []).filter(x => {
                                    const k = x && (x.isPlaylist ? `pl:${x.playlistId}` : x.videoId);
                                    return k && !existingIds.has(k);
                                });
                                STATE.liveSearchResults.items = [...(STATE.liveSearchResults.items || []), ...uniqueNew];
                                STATE.liveSearchResults.page = nextPage;
                                STATE.liveSearchResults.loadingMore = false;
                                if (!uniqueNew.length) {
                                    showToast('No additional unique results found');
                                }
                                renderYtmView();
                            });
                            moreWrap.appendChild(moreBtn);
                            feedEl.appendChild(moreWrap);
                        }
                    } else {
                        const empty = document.createElement('div');
                        empty.className = 'ytm-empty-state';
                        empty.textContent = `No YouTube results found for "${ytmSearchQuery}".`;
                        feedEl.appendChild(empty);
                    }
                    return;
                }

                if (ytmWatchNextActive && STATE.activeVideoId) {
                    if (Array.isArray(STATE.queue) && STATE.queue.length > 0) {
                        const qBox = document.createElement('section');
                        qBox.className = 'ytm-watch-queue-box';
                        qBox.id = 'ytm-watch-queue-box';

                        const qHdr = document.createElement('div');
                        qHdr.className = 'ytm-watch-queue-hdr';
                        qHdr.innerHTML = `
                            <span class="ytm-watch-queue-title">Next in Queue (${STATE.queue.length})</span>
                            <button type="button" class="ytm-watch-queue-clear">Clear</button>
                        `;
                        qHdr.querySelector('.ytm-watch-queue-clear').addEventListener('click', () => {
                            STATE.queue = [];
                            saveState();
                            renderAll();
                            showToast('Queue cleared');
                        });
                        qBox.appendChild(qHdr);

                        STATE.queue.forEach((qt, qIdx) => {
                            if (!qt || !qt.videoId) return;
                            const thumb = getPrimaryThumbnail(qt);
                            const row = document.createElement('div');
                            row.className = 'ytm-watch-queue-row';
                            row.innerHTML = `
                                <div class="ytm-wq-thumb-wrap">
                                    <img src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                                    <span class="ytm-wq-pos">#${qIdx + 1}</span>
                                </div>
                                <div class="ytm-wq-meta">
                                    <div class="ytm-wq-name">${escapeHtml(qt.title || qt.videoId)}</div>
                                    <div class="ytm-wq-sub">${escapeHtml(qt.channel || qt.category || 'Queued')}</div>
                                </div>
                                <button type="button" class="ytm-wq-remove" title="Remove from queue" aria-label="Remove from queue">✕</button>
                            `;
                            attachThumbnailFallback(row.querySelector('img'), qt.videoId);
                            row.addEventListener('click', (e) => {
                                if (e.target.closest('.ytm-wq-remove')) return;
                                STATE.queue = STATE.queue.filter(x => x && x.videoId !== qt.videoId);
                                saveState();
                                selectAndPlayInYtm(qt, false);
                            });
                            row.querySelector('.ytm-wq-remove').addEventListener('click', (e) => {
                                e.stopPropagation();
                                STATE.queue = STATE.queue.filter(x => x && x.videoId !== qt.videoId);
                                saveState();
                                renderAll();
                                showToast('Removed from queue');
                            });
                            qBox.appendChild(row);
                        });
                        feedEl.appendChild(qBox);
                    }

                    if (ytmActivePlaylist.playlistId) {
                        const curIdx = ytmActivePlaylist.items.findIndex(x => x && x.videoId === STATE.activeVideoId);
                        const plHdr = document.createElement('div');
                        plHdr.className = 'ytm-feed-cat-header ytm-upnext-hdr';
                        const posText = curIdx >= 0 ? ` · ${curIdx + 1} / ${ytmActivePlaylist.totalVideos || ytmActivePlaylist.items.length}` : (ytmActivePlaylist.totalVideos ? ` · ${ytmActivePlaylist.totalVideos} videos` : '');
                        plHdr.innerHTML = `<span>📚 ${escapeHtml(ytmActivePlaylist.title || 'Playlist')}${escapeHtml(posText)}</span>`;
                        feedEl.appendChild(plHdr);

                        if (ytmActivePlaylist.loading && !ytmActivePlaylist.items.length) {
                            feedEl.appendChild(createLiveSkeletonGrid(6));
                            return;
                        }
                        if (!ytmActivePlaylist.items.length) {
                            const empty = document.createElement('div');
                            empty.className = 'ytm-empty-state';
                            empty.textContent = 'Could not load playlist videos.';
                            feedEl.appendChild(empty);
                            return;
                        }
                        ytmActivePlaylist.items.forEach((yt, idx) => {
                            feedEl.appendChild(createYtmVideoCard({
                                id: `yt-${yt.videoId}`,
                                videoId: yt.videoId,
                                playlistId: ytmActivePlaylist.playlistId,
                                playlistIndex: yt.index || (idx + 1),
                                title: yt.title || `Video ${idx + 1}`,
                                category: 'Playlist',
                                channel: yt.channel || 'YouTube',
                                duration: yt.duration || '',
                                thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                            }));
                        });
                        if (ytmActivePlaylist.hasMore && ytmActivePlaylist.nextCursorVideoId) {
                            const nextStart = ytmActivePlaylist.items.length + 1;
                            const nextEnd = Math.min(ytmActivePlaylist.totalVideos || (nextStart + 99), nextStart + 99);
                            const plMoreWrap = document.createElement('div');
                            plMoreWrap.className = 'ytm-load-more-wrap';
                            const plMoreBtn = document.createElement('button');
                            plMoreBtn.type = 'button';
                            plMoreBtn.className = 'ytm-load-more-btn';
                            plMoreBtn.id = 'ytm-playlist-load-more-btn';
                            plMoreBtn.disabled = Boolean(ytmActivePlaylist.loadingMore);
                            plMoreBtn.textContent = ytmActivePlaylist.loadingMore
                                ? 'Loading next playlist videos…'
                                : `Load More Videos (#${nextStart}–#${nextEnd})`;
                            plMoreBtn.addEventListener('click', async () => {
                                if (ytmActivePlaylist.loadingMore || !ytmActivePlaylist.playlistId) return;
                                const activeListId = ytmActivePlaylist.playlistId;
                                ytmActivePlaylist.loadingMore = true;
                                renderYtmView();
                                const more = await fetchLiveYouTubePlaylist(
                                    activeListId,
                                    '',
                                    ytmActivePlaylist.nextCursorVideoId,
                                    ytmActivePlaylist.items.length
                                );
                                if (ytmActivePlaylist.playlistId !== activeListId) return;
                                const seenIds = new Set(ytmActivePlaylist.items.map(x => x && x.videoId));
                                const uniqueNew = (more.items || []).filter(x => x && x.videoId && !seenIds.has(x.videoId));
                                ytmActivePlaylist.items = [...ytmActivePlaylist.items, ...uniqueNew];
                                ytmActivePlaylist.totalVideos = Math.max(ytmActivePlaylist.totalVideos, more.totalVideos || 0, ytmActivePlaylist.items.length);
                                ytmActivePlaylist.hasMore = Boolean(more.hasMore) && uniqueNew.length > 0;
                                ytmActivePlaylist.nextCursorVideoId = more.nextCursorVideoId || (ytmActivePlaylist.items.length ? ytmActivePlaylist.items[ytmActivePlaylist.items.length - 1].videoId : '');
                                ytmActivePlaylist.loadingMore = false;
                                if (!uniqueNew.length) showToast('All playlist videos loaded ✓');
                                renderYtmView();
                            });
                            plMoreWrap.appendChild(plMoreBtn);
                            feedEl.appendChild(plMoreWrap);
                        }
                        return;
                    }

                    const wnHdr = document.createElement('div');
                    wnHdr.className = 'ytm-feed-cat-header ytm-upnext-hdr';
                    const sInfo = ytmWatchNextState.seriesInfo;
                    const label = sInfo
                        ? `▶ Up Next · ${sInfo.partType === '#' ? '#' : sInfo.partType + ' '}${sInfo.nextNum} & Related`
                        : '▶ Up Next · Related Videos';
                    wnHdr.innerHTML = `<span>${escapeHtml(label)}</span>`;
                    feedEl.appendChild(wnHdr);

                    if (ytmWatchNextState.loading && !ytmWatchNextState.items.length) {
                        feedEl.appendChild(createLiveSkeletonGrid(6));
                        return;
                    }
                    const hiddenWn = getHiddenVideos();
                    const hiddenChWn = getHiddenChannels();
                    const wnTracks = (ytmWatchNextState.items || [])
                        .filter(yt => yt && yt.videoId && (yt.isPlaylist || yt.videoId !== STATE.activeVideoId) && !hiddenWn.has(yt.videoId) && !hiddenChWn.has(String(yt.channel || '').toLowerCase()))
                        .map(yt => ({
                            id: yt.isPlaylist ? `ytpl-${yt.playlistId}` : `yt-${yt.videoId}`,
                            videoId: yt.videoId,
                            isPlaylist: Boolean(yt.isPlaylist && yt.playlistId),
                            playlistId: yt.playlistId || '',
                            videoCount: yt.videoCount || '',
                            title: yt.title || `YouTube Video (${yt.videoId})`,
                            category: yt.isPlaylist ? 'Playlist' : (yt.channel || 'Up Next'),
                            channel: yt.channel || 'YouTube',
                            views: yt.views || '',
                            published: yt.published || '',
                            duration: yt.duration || '',
                            thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                        }));
                    if (!wnTracks.length) {
                        const empty = document.createElement('div');
                        empty.className = 'ytm-empty-state';
                        empty.textContent = 'No related videos found.';
                        feedEl.appendChild(empty);
                        return;
                    }
                    wnTracks.forEach(t => feedEl.appendChild(createYtmVideoCard(t)));
                    if (ytmHomeScrollObserver) {
                        ytmHomeScrollObserver.disconnect();
                        ytmHomeScrollObserver = null;
                    }
                    if (ytmWatchNextState.hasMore) {
                        const wnMoreWrap = document.createElement('div');
                        wnMoreWrap.className = 'ytm-load-more-wrap';
                        const wnMoreBtn = document.createElement('button');
                        wnMoreBtn.type = 'button';
                        wnMoreBtn.className = 'ytm-load-more-btn';
                        wnMoreBtn.id = 'ytm-upnext-load-more-btn';
                        wnMoreBtn.textContent = ytmWatchNextState.loadingMore ? 'Loading more videos…' : 'Load More Videos';
                        wnMoreBtn.disabled = Boolean(ytmWatchNextState.loadingMore);
                        wnMoreBtn.addEventListener('click', () => loadMoreYtmWatchNext());
                        wnMoreWrap.appendChild(wnMoreBtn);
                        feedEl.appendChild(wnMoreWrap);
                        if ('IntersectionObserver' in window && !ytmWatchNextState.loadingMore) {
                            ytmHomeScrollObserver = new IntersectionObserver((entries) => {
                                if (entries.some(e => e.isIntersecting) && ytmWatchNextState.hasMore && !ytmWatchNextState.loadingMore) {
                                    if (ytmHomeScrollObserver) ytmHomeScrollObserver.disconnect();
                                    loadMoreYtmWatchNext();
                                }
                            }, { root: feedEl, rootMargin: '220px' });
                            ytmHomeScrollObserver.observe(wnMoreWrap);
                        }
                    }
                    return;
                }

                if (ytmHomeScrollObserver) {
                    ytmHomeScrollObserver.disconnect();
                    ytmHomeScrollObserver = null;
                }

                const hiddenSet = getHiddenVideos();
                let tracks = [];
                if (YTM_FEED_TABS.has(currentSection)) {
                    const followedList = currentSection === 'subs' ? getFollowedChannels() : [];
                    const useFollowedSubs = currentSection === 'subs' && followedList.length > 0;

                    if (useFollowedSubs) {
                        const subsKey = followedList.map(c => c.toLowerCase()).join('|');
                        const subsStale = ytmFollowedSubsState.key !== subsKey || !ytmFollowedSubsState.fetchedAt || (Date.now() - ytmFollowedSubsState.fetchedAt) >= YTM_TRENDING_TTL_MS;
                        if (subsStale && !ytmFollowedSubsState.loading) {
                            loadYtmFollowedSubsFeed(false);
                        }
                    } else {
                        const slot = ytmCategoryFeeds[currentSection];
                        const stale = !slot || !slot.fetchedAt || (Date.now() - slot.fetchedAt) >= YTM_TRENDING_TTL_MS;
                        if (stale && (!slot || !slot.loading)) {
                            loadYtmCategoryFeed(currentSection, false);
                        }
                    }

                    if (currentSection === 'home') {
                        renderYtmHomeTopicChips();
                        loadYtmHomeShorts(getRelatedHomeShortsTopic(), false);
                        if (ytmHomeTopic === 'All') {
                            loadYtmPersonalizedHome(false);
                            renderYtmContinueWatchingSection();
                            renderYtmForYouSection();
                            renderYtmTrendingSection();
                        }
                    }

                    if (currentSection === 'subs') {
                        const subsBar = document.createElement('div');
                        subsBar.className = 'ytm-subs-bar';
                        subsBar.id = 'ytm-subs-bar';
                        if (followedList.length) {
                            if (ytmSubsFilterChannel && !followedList.some(c => c.toLowerCase() === ytmSubsFilterChannel.toLowerCase())) {
                                ytmSubsFilterChannel = '';
                            }
                            const allPill = document.createElement('button');
                            allPill.type = 'button';
                            allPill.className = `ytm-subs-chip ytm-subs-filter-btn${!ytmSubsFilterChannel ? ' active' : ''}`;
                            allPill.textContent = 'All';
                            allPill.addEventListener('click', () => {
                                ytmSubsFilterChannel = '';
                                renderYtmView();
                            });
                            subsBar.appendChild(allPill);

                            followedList.forEach(ch => {
                                const isSel = ytmSubsFilterChannel.toLowerCase() === ch.toLowerCase();
                                const pill = document.createElement('span');
                                pill.className = `ytm-subs-chip${isSel ? ' active' : ''}`;
                                pill.innerHTML = `<button type="button" class="ytm-subs-select" title="Filter by ${escapeHtml(ch)}">${escapeHtml(ch)}</button><button type="button" class="ytm-subs-unfollow" title="Unfollow ${escapeHtml(ch)}" aria-label="Unfollow ${escapeHtml(ch)}">✕</button>`;
                                pill.querySelector('.ytm-subs-select').addEventListener('click', () => {
                                    ytmSubsFilterChannel = isSel ? '' : ch;
                                    renderYtmView();
                                });
                                pill.querySelector('.ytm-subs-unfollow').addEventListener('click', (e) => {
                                    e.stopPropagation();
                                    toggleFollowChannel(ch);
                                });
                                subsBar.appendChild(pill);
                            });
                        } else {
                            subsBar.innerHTML = `<span class="ytm-subs-hint">Tap <strong>+ Follow</strong> on any video or player bar to see your favorite channels here.</span>`;
                        }
                        feedEl.appendChild(subsBar);
                    }

                    const meta = YTM_TAB_META[currentSection] || { title: currentSection, empty: 'No videos found.' };
                    const todMeta = getTimeOfDayMeta();
                    const headerTitle = currentSection === 'home'
                        ? (ytmHomeTopic === 'All' ? `${todMeta.label} · All Topics` : `✨ ${ytmHomeTopic}`)
                        : (useFollowedSubs ? `📺 Following (${followedList.length})` : meta.title);

                    const secHdr = document.createElement('div');
                    secHdr.className = 'ytm-feed-cat-header';
                    secHdr.innerHTML = `
                        <span>${escapeHtml(headerTitle)}</span>
                        <button type="button" class="ytm-trending-refresh" title="Refresh" aria-label="Refresh">↻</button>
                    `;
                    secHdr.querySelector('.ytm-trending-refresh').addEventListener('click', () => {
                        if (useFollowedSubs) loadYtmFollowedSubsFeed(true);
                        else {
                            loadYtmCategoryFeed(currentSection, true);
                            if (currentSection === 'home') {
                                loadYtmPersonalizedHome(true);
                                loadYtmHomeShorts(getRelatedHomeShortsTopic(), true);
                            }
                        }
                        showToast('Refreshing feed…');
                    });
                    feedEl.appendChild(secHdr);

                    if (useFollowedSubs) {
                        if (ytmFollowedSubsState.loading && !ytmFollowedSubsState.items.length) {
                            feedEl.appendChild(createLiveSkeletonGrid(6));
                            return;
                        }
                        tracks = (ytmFollowedSubsState.items || [])
                            .filter(yt => !ytmSubsFilterChannel || String(yt.category || yt.channel || '').toLowerCase() === ytmSubsFilterChannel.toLowerCase())
                            .map(yt => ({
                            id: `yt-${yt.videoId}`,
                            videoId: yt.videoId,
                            title: yt.title || `YouTube Video (${yt.videoId})`,
                            category: yt.category || yt.channel || 'Following',
                            channel: yt.channel || yt.category || 'YouTube',
                            views: yt.views || '',
                            published: yt.published || '',
                            duration: yt.duration || '',
                            thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                        }));
                    } else {
                        const currentSlot = ytmCategoryFeeds[currentSection];
                        const hasPersonalHome = currentSection === 'home' && ytmHomeTopic === 'All' && ytmPersonalHomeState.items.length > 0;
                        if ((!currentSlot || currentSlot.loading) && !(currentSlot && currentSlot.items.length) && !hasPersonalHome) {
                            feedEl.appendChild(createLiveSkeletonGrid(6));
                            return;
                        }

                        tracks = ((currentSlot && currentSlot.items) || []).map(yt => ({
                            id: `yt-${yt.videoId}`,
                            videoId: yt.videoId,
                            title: yt.title || `YouTube Video (${yt.videoId})`,
                            category: yt.category || yt.channel || currentSection,
                            channel: yt.channel || 'YouTube',
                            views: yt.views || '',
                            published: yt.published || '',
                            duration: yt.duration || '',
                            thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                        }));

                        if (currentSection === 'home') {
                            if (ytmHomeTopic !== 'All') {
                                tracks = tracks.filter(t => String(t.category || '').toLowerCase() === ytmHomeTopic.toLowerCase());
                                if (tracks.length < 6 && currentSlot && currentSlot.hasMore && !currentSlot.loadingMore) {
                                    loadYtmCategoryFeed('home', false, (currentSlot.page || 1) + 1);
                                }
                            } else {
                                const catOrdered = applyTimeOfDayOrder(tracks);
                                if (hasPersonalHome) {
                                    const seenFeedIds = new Set();
                                    const personalMapped = ytmPersonalHomeState.items
                                        .filter(yt => yt && yt.videoId && !seenFeedIds.has(yt.videoId))
                                        .map(yt => {
                                            seenFeedIds.add(yt.videoId);
                                            return {
                                                id: `yt-${yt.videoId}`,
                                                videoId: yt.videoId,
                                                title: yt.title || `YouTube Video (${yt.videoId})`,
                                                category: yt.category || yt.channel || 'For You',
                                                channel: yt.channel || 'YouTube',
                                                views: yt.views || '',
                                                published: yt.published || '',
                                                duration: yt.duration || '',
                                                thumbnail: yt.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(yt.videoId)}/hqdefault.jpg`
                                            };
                                        });
                                    const uniqueCats = catOrdered.filter(t => t && t.videoId && !seenFeedIds.has(t.videoId));
                                    const interleaved = [];
                                    let pIdx = 0;
                                    let cIdx = 0;
                                    // Personal keywords get priority (2:1 interleaved) while 13 categories fill the rest
                                    while (pIdx < personalMapped.length || cIdx < uniqueCats.length) {
                                        if (pIdx < personalMapped.length) interleaved.push(personalMapped[pIdx++]);
                                        if (pIdx < personalMapped.length) interleaved.push(personalMapped[pIdx++]);
                                        if (cIdx < uniqueCats.length) interleaved.push(uniqueCats[cIdx++]);
                                    }
                                    tracks = interleaved;
                                } else {
                                    tracks = catOrdered;
                                }
                            }
                        }
                    }

                    const hiddenChSet = getHiddenChannels();
                    tracks = tracks.filter(t => t && t.videoId && !hiddenSet.has(t.videoId) && !hiddenChSet.has(String(t.channel || '').toLowerCase()));
                } else if (currentSection === 'library') {
                    tracks = getAllSongsList();
                } else if (currentSection === 'liked') {
                    const liveItems = (STATE.liveSearchResults && Array.isArray(STATE.liveSearchResults.items))
                        ? STATE.liveSearchResults.items
                        : [];
                    const feedPool = Object.values(ytmCategoryFeeds).flatMap(f => (f && Array.isArray(f.items)) ? f.items : []);
                    const knownPool = [...getAllSongsList(), ...(STATE.history || []), ...liveItems, ...(ytmTrendingState.items || []), ...(ytmForYouState.items || []), ...(ytmWatchNextState.items || []), ...feedPool];
                    tracks = (STATE.favorites || []).map(fav => {
                        const vid = typeof fav === 'string' ? fav : (fav && fav.videoId);
                        if (!vid) return null;
                        return knownPool.find(t => t && t.videoId === vid) || {
                            videoId: vid,
                            title: `YouTube Video · ${vid}`,
                            category: 'Liked',
                            thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg`
                        };
                    }).filter(Boolean);
                } else if (currentSection === 'saved') {
                    tracks = STATE.items || [];
                } else if (currentSection === 'queue') {
                    tracks = STATE.queue || [];
                    if (tracks.length) {
                        const qBar = document.createElement('div');
                        qBar.className = 'ytm-queue-clear-bar';
                        qBar.innerHTML = `<span>${tracks.length} track${tracks.length === 1 ? '' : 's'} in queue</span><button type="button" class="ytm-queue-clear-btn">Clear Queue</button>`;
                        qBar.querySelector('.ytm-queue-clear-btn').addEventListener('click', () => {
                            STATE.queue = [];
                            saveState();
                            renderAll();
                            showToast('Queue cleared');
                        });
                        feedEl.appendChild(qBar);
                    }
                } else if (currentSection === 'history') {
                    tracks = STATE.history || [];
                }

                // In discovery feed sections, hide the currently playing video below the top player;
                // in Liked / Saved / Queue / History, always show all matching items including the active track.
                const hideActiveInFeed = YTM_FEED_TABS.has(currentSection) || currentSection === 'library';
                const listTracks = (hideActiveInFeed && STATE.activeVideoId)
                    ? tracks.filter(t => t && t.videoId !== STATE.activeVideoId)
                    : tracks;

                if (!listTracks.length) {
                    const empty = document.createElement('div');
                    empty.className = 'ytm-empty-state';
                    empty.textContent = currentSection === 'liked'
                        ? 'No liked videos yet. Tap 🤍 on any video!'
                        : (currentSection === 'saved' ? 'No saved videos yet. Tap 🔖 on any video!' : 'No videos found in this section.');
                    feedEl.appendChild(empty);
                    return;
                }

                const homeShortsPool = (currentSection === 'home' && !ytmSearchQuery && !isWatchMode)
                    ? (ytmHomeShortsState.items || []).filter(s => s && s.videoId && !hiddenSet.has(s.videoId))
                    : [];
                const homeShortsTopicLabel = ytmHomeTopic && ytmHomeTopic !== 'All'
                    ? ytmHomeTopic
                    : (String(ytmHomeShortsState.topic || '').startsWith('personal:') ? 'For You' : String(ytmHomeShortsState.topic || '').replace(/^topic:/, ''));

                listTracks.forEach((t, idx) => {
                    feedEl.appendChild(createYtmVideoCard(t));
                    if (homeShortsPool.length && idx === 2) {
                        feedEl.appendChild(createYtmShortsShelfEl(homeShortsPool.slice(0, 10), homeShortsTopicLabel));
                    } else if (homeShortsPool.length > 10 && idx === 11) {
                        feedEl.appendChild(createYtmShortsShelfEl(homeShortsPool.slice(10, 20), 'More Shorts'));
                    }
                });
                if (homeShortsPool.length && listTracks.length <= 2) {
                    feedEl.appendChild(createYtmShortsShelfEl(homeShortsPool.slice(0, 10), homeShortsTopicLabel));
                }

                if (YTM_FEED_TABS.has(currentSection)) {
                    const followedListMore = currentSection === 'subs' ? getFollowedChannels() : [];
                    const useFollowedSubsMore = currentSection === 'subs' && followedListMore.length > 0;
                    const activeSlot = useFollowedSubsMore ? ytmFollowedSubsState : ytmCategoryFeeds[currentSection];
                    if (activeSlot && activeSlot.hasMore) {
                        const moreWrap = document.createElement('div');
                        moreWrap.className = 'ytm-load-more-wrap';
                        const moreBtn = document.createElement('button');
                        moreBtn.type = 'button';
                        moreBtn.className = 'ytm-load-more-btn';
                        moreBtn.id = currentSection === 'home' ? 'ytm-home-load-more-btn' : `ytm-${currentSection}-load-more-btn`;
                        moreBtn.textContent = activeSlot.loadingMore ? 'Loading more videos…' : 'Load More Videos';
                        moreBtn.disabled = Boolean(activeSlot.loadingMore);
                        const triggerMore = () => {
                            const nextP = (activeSlot.page || 1) + 1;
                            if (useFollowedSubsMore) loadYtmFollowedSubsFeed(false, nextP);
                            else loadYtmCategoryFeed(currentSection, false, nextP);
                        };
                        moreBtn.addEventListener('click', triggerMore);
                        moreWrap.appendChild(moreBtn);
                        feedEl.appendChild(moreWrap);
                        // Infinite Scroll via IntersectionObserver across Home & all Category tabs
                        if ('IntersectionObserver' in window && !activeSlot.loadingMore) {
                            ytmHomeScrollObserver = new IntersectionObserver((entries) => {
                                if (entries.some(e => e.isIntersecting) && activeSlot.hasMore && !activeSlot.loadingMore) {
                                    if (ytmHomeScrollObserver) ytmHomeScrollObserver.disconnect();
                                    triggerMore();
                                }
                            }, { root: feedEl, rootMargin: '220px' });
                            ytmHomeScrollObserver.observe(moreWrap);
                        }
                    }
                }
            };

            const openDrawer = (mode) => {
                if (!drawer || !drawerInput) return;
                drawerMode = mode;
                drawer.removeAttribute('hidden');
                drawerInput.value = mode === 'search' ? ytmSearchQuery : '';
                drawerInput.placeholder = mode === 'add'
                    ? 'Paste YouTube video link (watch, Shorts, youtu.be)…'
                    : 'Search videos in libraries…';
                drawerInput.focus();
            };

            const enterYtm = () => {
                if (STATE.experienceMode === 'audio') {
                    setExperienceMode('video');
                }
                isYtmActive = true;
                document.documentElement.classList.add('is-yt-mobile-ui');
                document.body.classList.add('is-yt-mobile-ui');
                shell.removeAttribute('hidden');
                if (drawer) drawer.removeAttribute('hidden');
                renderYtmView();
            };

            const exitYtm = () => {
                if (ytmShortsState && ytmShortsState.active) {
                    exitShortsMode('home', true);
                }
                isYtmActive = false;
                document.documentElement.classList.remove('is-yt-mobile-ui');
                document.body.classList.remove('is-yt-mobile-ui');
                shell.setAttribute('hidden', '');
                restorePlayerToPane();
                renderAll();
            };

            const ytmModeVideoBtn = document.getElementById('ytm-mode-video-btn');
            const ytmBgPlayBtn = document.getElementById('ytm-bg-play-btn');
            if (ytmModeVideoBtn) {
                ytmModeVideoBtn.addEventListener('click', () => {
                    exitYtm();
                    setExperienceMode('video');
                });
            }
            if (ytmBgPlayBtn) {
                ytmBgPlayBtn.addEventListener('click', () => {
                    if (DOM.bgPlayBtn) DOM.bgPlayBtn.click();
                    ytmBgPlayBtn.classList.toggle('active', Boolean(STATE.bgPlay));
                });
            }

            // Unified Top-Bar Mode Changer Dropdowns (Sonora <-> Audio)
            const modeDropdowns = [
                {
                    wrap: document.getElementById('main-mode-dropdown'),
                    trigger: document.getElementById('main-mode-trigger'),
                    menu: document.getElementById('main-mode-menu')
                },
                {
                    wrap: document.getElementById('ytm-mode-dropdown'),
                    trigger: document.getElementById('ytm-mode-trigger'),
                    menu: document.getElementById('ytm-mode-menu')
                }
            ].filter(d => d.wrap && d.trigger && d.menu);

            const closeAllModeDropdowns = () => {
                modeDropdowns.forEach(d => {
                    d.menu.setAttribute('hidden', '');
                    d.trigger.setAttribute('aria-expanded', 'false');
                });
            };

            const syncModeDropdownLabels = () => {
                const activeKey = isYtmActive ? 'sonora' : 'audio';
                modeDropdowns.forEach(d => {
                    d.menu.querySelectorAll('.mode-dd-item').forEach(item => {
                        const isMatch = item.dataset.switchMode === activeKey;
                        item.classList.toggle('active', isMatch);
                        const chk = item.querySelector('.mode-dd-check');
                        if (chk) chk.textContent = isMatch ? '✓' : '';
                    });
                });
            };

            modeDropdowns.forEach(d => {
                d.trigger.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const isOpen = !d.menu.hasAttribute('hidden');
                    closeAllModeDropdowns();
                    if (!isOpen) {
                        syncModeDropdownLabels();
                        d.menu.removeAttribute('hidden');
                        d.trigger.setAttribute('aria-expanded', 'true');
                    }
                });
                d.menu.querySelectorAll('.mode-dd-item').forEach(item => {
                    item.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const targetMode = item.dataset.switchMode;
                        closeAllModeDropdowns();
                        if (targetMode === 'sonora') {
                            enterYtm();
                        } else if (targetMode === 'audio') {
                            exitYtm();
                            setExperienceMode('audio');
                        }
                        syncModeDropdownLabels();
                    });
                });
            });

            document.addEventListener('click', (e) => {
                if (!e.target.closest('.mode-dropdown')) {
                    closeAllModeDropdowns();
                }
            });

            triggerBtn.addEventListener('click', enterYtm);
            if (exitBtn) {
                exitBtn.addEventListener('click', () => {
                    exitYtm();
                    setExperienceMode('audio');
                });
            }
            if (exitBrandBtn) {
                exitBrandBtn.addEventListener('click', () => {
                    exitWatchMode();
                    ytmSearchQuery = '';
                    setSection('home');
                });
            }

            const renderLibSideList = () => {
                if (!libSideList) return;
                const allTracks = getAllSongsList();
                if (libSideCount) libSideCount.textContent = String(allTracks.length);
                libSideList.innerHTML = '';
                if (!allTracks.length) {
                    const empty = document.createElement('div');
                    empty.className = 'ytm-empty-state';
                    empty.textContent = 'No library tracks available yet.';
                    libSideList.appendChild(empty);
                    return;
                }
                allTracks.forEach(track => {
                    const row = document.createElement('div');
                    const isPlaying = STATE.activeVideoId === track.videoId;
                    const isFav = STATE.favorites.includes(track.videoId);
                    row.className = `ytm-lib-side-item${isPlaying ? ' playing' : ''}`;
                    const thumb = track.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(track.videoId)}/hqdefault.jpg`;
                    const subText = track._libName || track.category || 'Sonora Library';
                    row.innerHTML = `
                        <img class="ytm-lib-side-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">
                        <div class="ytm-lib-side-meta">
                            <div class="ytm-lib-side-name">${escapeHtml(track.title || track.videoId)}</div>
                            <div class="ytm-lib-side-sub">${escapeHtml(subText)}${isPlaying ? ' · ▶ Playing' : ''}</div>
                        </div>
                        <div class="ytm-lib-side-actions">
                            <button type="button" class="ytm-side-act-btn ytm-side-fav-btn${isFav ? ' is-active-like' : ''}" title="${isFav ? 'Unlike' : 'Like'}" aria-label="Like">${YT_ICONS.like(isFav)}</button>
                            <button type="button" class="ytm-side-act-btn ytm-side-queue-btn" title="Add to Queue" aria-label="Add to Queue">${YT_ICONS.queue()}</button>
                        </div>
                    `;
                    attachThumbnailFallback(row.querySelector('.ytm-lib-side-thumb'), track.videoId);
                    row.addEventListener('click', (e) => {
                        if (e.target.closest('.ytm-lib-side-actions')) return;
                        closeLibSideDrawer();
                        selectAndPlayInYtm(track, false);
                    });
                    row.querySelector('.ytm-side-fav-btn').addEventListener('click', (e) => {
                        e.stopPropagation();
                        toggleFavorite(track);
                    });
                    row.querySelector('.ytm-side-queue-btn').addEventListener('click', (e) => {
                        e.stopPropagation();
                        addToQueue(track);
                    });
                    libSideList.appendChild(row);
                });
            };

            const openLibSideDrawer = () => {
                if (!libSideOverlay) return;
                renderLibSideList();
                libSideOverlay.removeAttribute('hidden');
                requestAnimationFrame(() => libSideOverlay.classList.add('open'));
            };

            const closeLibSideDrawer = () => {
                if (!libSideOverlay) return;
                libSideOverlay.classList.remove('open');
                setTimeout(() => {
                    if (!libSideOverlay.classList.contains('open')) {
                        libSideOverlay.setAttribute('hidden', '');
                    }
                }, 220);
            };

            if (libSideBackdrop) libSideBackdrop.addEventListener('click', closeLibSideDrawer);
            if (libSideClose) libSideClose.addEventListener('click', closeLibSideDrawer);

            if (topTabsEl) {
                topTabsEl.querySelectorAll('.ytm-top-tab').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const tab = btn.dataset.ytmTab;
                        if (tab === 'library') {
                            openLibSideDrawer();
                            return;
                        }
                        exitWatchMode();
                        ytmSearchQuery = '';
                        setSection(tab);
                    });
                });
            }

            if (bottomNavEl) {
                bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const nav = btn.dataset.ytmNav;
                        if (nav === 'add') {
                            openDrawer('add');
                            return;
                        }
                        if (nav === 'library-drawer') {
                            shell.classList.remove('is-sidebar-drawer-open');
                            openLibSideDrawer();
                            return;
                        }
                        if (nav === 'audio-mode') {
                            shell.classList.remove('is-sidebar-drawer-open');
                            exitYtm();
                            setExperienceMode('audio');
                            return;
                        }
                        if (nav === 'shorts') {
                            if (ytmShortsState.active) {
                                goToShortDelta(1);
                            } else {
                                openShortsMode();
                            }
                            return;
                        }
                        if (ytmShortsState.active) {
                            exitShortsMode(nav === 'home' ? 'home' : nav, true);
                        }
                        exitWatchMode();
                        ytmSearchQuery = '';
                        if (drawerInput) drawerInput.value = '';
                        if (drawerSubmit) drawerSubmit.classList.remove('has-text');
                        if (drawerClose) drawerClose.hidden = true;
                        if (nav === 'blocked') {
                            currentSection = 'blocked';
                            bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(b => b.classList.toggle('active', b.dataset.ytmNav === 'blocked'));
                            renderBlockedManager();
                            return;
                        }
                        if (nav === 'privacy') {
                            currentSection = 'privacy';
                            bottomNavEl.querySelectorAll('.ytm-nav-item').forEach(b => b.classList.toggle('active', b.dataset.ytmNav === 'privacy'));
                            renderPrivacySecurityInfo();
                            return;
                        }
                        setSection(nav);
                    });
                });
            }

            const searchSuggestEl = document.getElementById('ytm-search-suggest');
            const YTM_DEFAULT_SUGGESTIONS = [
                'Arijit Singh hits',
                'Karan Aujla new song',
                'Hindi podcast',
                'Stand up comedy India',
                'Lo-fi Bollywood chill',
                'Cricket highlights',
                'New movie trailers 2026',
                '90s Bollywood songs',
                'Tech reviews India',
                'Live news India'
            ];

            const saveRecentSearch = (term) => {
                const clean = String(term || '').trim();
                if (!clean || getVideoId(clean)) return;
                if (window.SonoraKeywordStore) {
                    window.SonoraKeywordStore.addSearchKeyword(clean);
                } else {
                    const next = [clean, ...getRecentSearches().filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 30);
                    try { localStorage.setItem(YTM_RECENT_KEY, JSON.stringify(next)); } catch {}
                }
            };

            const removeRecentSearch = (term) => {
                if (window.SonoraKeywordStore) {
                    window.SonoraKeywordStore.removeSearchKeyword(term);
                } else {
                    const next = getRecentSearches().filter(x => x.toLowerCase() !== String(term).toLowerCase());
                    try { localStorage.setItem(YTM_RECENT_KEY, JSON.stringify(next)); } catch {}
                }
            };

            const hideSearchSuggest = () => {
                if (searchSuggestEl) searchSuggestEl.setAttribute('hidden', '');
            };

            const runYtmSearchQuery = async (val) => {
                const clean = String(val || '').trim();
                if (!clean) return;
                hideSearchSuggest();
                if (drawerInput) drawerInput.value = clean;
                if (drawerSubmit) drawerSubmit.classList.add('has-text');
                if (drawerClose) drawerClose.hidden = false;
                if (drawerMode === 'add' || getVideoId(clean)) {
                    if (addSongsToLibrary(clean, STATE.activeLibraryId, true)) {
                        if (drawerInput) drawerInput.value = '';
                        if (drawerSubmit) drawerSubmit.classList.remove('has-text');
                        if (drawerClose) drawerClose.hidden = true;
                        mountPlayerToYtm();
                        updateNowPlayingBar();
                        renderYtmView();
                    }
                } else {
                    if (ytmShortsState.active) {
                        exitShortsMode('home', true);
                    }
                    exitWatchMode();
                    saveRecentSearch(clean);
                    ytmSearchFilter = 'all';
                    ytmSearchQuery = clean;
                    if (SONORA_YT_API_BASE) {
                        STATE.liveSearchResults = { query: clean, items: [], shorts: [], loading: true };
                        renderYtmView();
                        const liveItems = await fetchLiveYouTubeSearch(clean);
                        let relatedShorts = liveSearchShortsCache.get(clean.toLowerCase()) || [];
                        STATE.liveSearchResults = { query: clean, items: liveItems, shorts: relatedShorts, loading: false };
                        renderYtmView();
                        if (relatedShorts.length < 4) {
                            fetchLiveYouTubeShorts(1, clean).then((sRes) => {
                                if (ytmSearchQuery !== clean || !STATE.liveSearchResults || STATE.liveSearchResults.query !== clean) return;
                                const extra = (sRes && Array.isArray(sRes.items)) ? sRes.items : [];
                                if (!extra.length) return;
                                const seenS = new Set(relatedShorts.map(x => x && x.videoId));
                                const combinedS = [...relatedShorts, ...extra.filter(x => x && x.videoId && !seenS.has(x.videoId))].slice(0, 14);
                                liveSearchShortsCache.set(clean.toLowerCase(), combinedS);
                                STATE.liveSearchResults.shorts = combinedS;
                                if (!ytmShortsState.active && !isWatchMode) renderYtmView();
                            }).catch(() => {});
                        }
                        return;
                    }
                    renderYtmView();
                }
            };

            const renderSearchSuggest = () => {
                if (!searchSuggestEl || !drawerInput) return;
                const q = drawerInput.value.trim().toLowerCase();
                const allStored = getRecentSearches();
                let rows = [];
                if (allStored.length > 0) {
                    // Show full list of stored search keywords, filtered as user types
                    rows = allStored
                        .filter(r => !q || r.toLowerCase().includes(q))
                        .map(text => ({ text, recent: true }));
                } else {
                    // New user: suggest from the existing 13 Home categories
                    const categorySuggestions = YTM_HOME_TOPICS.slice(1);
                    rows = categorySuggestions
                        .filter(s => !q || s.toLowerCase().includes(q))
                        .map(text => ({ text, recent: false }));
                }

                searchSuggestEl.innerHTML = '';
                if (!rows.length) {
                    hideSearchSuggest();
                    return;
                }
                rows.forEach(item => {
                    const row = document.createElement('div');
                    row.className = 'ytm-suggest-row';
                    row.setAttribute('role', 'option');
                    row.innerHTML = `
                        <span class="ytm-suggest-icon">${item.recent ? '🕒' : '🔍'}</span>
                        <span class="ytm-suggest-text">${escapeHtml(item.text)}</span>
                        ${item.recent ? '<button type="button" class="ytm-suggest-del" title="Remove" aria-label="Remove suggestion">✕</button>' : '<span class="ytm-suggest-arrow">↖</span>'}
                    `;
                    let handledSuggest = false;
                    const pickSuggest = (e) => {
                        if (e.target.closest('.ytm-suggest-del') || handledSuggest) return;
                        handledSuggest = true;
                        e.preventDefault();
                        if (drawerInput) drawerInput.blur();
                        runYtmSearchQuery(item.text);
                    };
                    row.addEventListener('mousedown', pickSuggest);
                    row.addEventListener('click', pickSuggest);
                    const delBtn = row.querySelector('.ytm-suggest-del');
                    if (delBtn) {
                        delBtn.addEventListener('mousedown', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            removeRecentSearch(item.text);
                            renderSearchSuggest();
                        });
                    }
                    searchSuggestEl.appendChild(row);
                });
                searchSuggestEl.removeAttribute('hidden');
            };

            if (searchToggleBtn) searchToggleBtn.addEventListener('click', () => openDrawer('search'));
            if (pasteToggleBtn) pasteToggleBtn.addEventListener('click', () => openDrawer('add'));
            if (drawerInput && drawerSubmit) {
                const syncDrawerGoBtn = () => {
                    const hasVal = drawerInput.value.trim().length > 0;
                    drawerSubmit.classList.toggle('has-text', hasVal);
                    if (drawerClose) drawerClose.hidden = !hasVal && !ytmSearchQuery;
                };
                drawerInput.addEventListener('focus', () => {
                    renderSearchSuggest();
                });
                drawerInput.addEventListener('click', () => {
                    renderSearchSuggest();
                });
                drawerInput.addEventListener('input', () => {
                    syncDrawerGoBtn();
                    renderSearchSuggest();
                });
                drawerInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') {
                        hideSearchSuggest();
                    } else if (e.key === 'Enter' || e.keyCode === 13) {
                        e.preventDefault();
                        drawerInput.blur();
                        runYtmSearchQuery(drawerInput.value);
                    }
                });
                syncDrawerGoBtn();
            }

            document.addEventListener('click', (e) => {
                if (!searchSuggestEl || searchSuggestEl.hasAttribute('hidden')) return;
                if (e.target.closest('#ytm-drawer-form') || e.target.closest('#ytm-search-suggest')) return;
                hideSearchSuggest();
            });

            if (drawerClose && drawer) {
                drawerClose.addEventListener('click', () => {
                    hideSearchSuggest();
                    if (drawerInput) drawerInput.value = '';
                    if (drawerSubmit) drawerSubmit.classList.remove('has-text');
                    drawerClose.hidden = true;
                    if (ytmSearchQuery) {
                        ytmSearchQuery = '';
                        renderYtmView();
                    }
                });
            }

            if (drawerForm && drawerInput) {
                drawerForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    drawerInput.blur();
                    await runYtmSearchQuery(drawerInput.value);
                });
            }

            if (npFollowBtn) {
                npFollowBtn.addEventListener('click', () => {
                    const track = getActiveOrResumedTrack();
                    const ch = getTrackChannelName(track);
                    if (!ch) {
                        showToast('Play a video to follow its channel');
                        return;
                    }
                    toggleFollowChannel(ch);
                });
            }
            if (npLikeBtn) {
                npLikeBtn.addEventListener('click', () => {
                    const track = getActiveOrResumedTrack();
                    if (!track) {
                        showToast('Play a video first to like ❤️');
                        return;
                    }
                    toggleFavorite(track);
                });
            }
            if (npSaveBtn) {
                npSaveBtn.addEventListener('click', () => {
                    toggleSaveTrack(getActiveOrResumedTrack());
                });
            }
            if (npQueueBtn) {
                npQueueBtn.addEventListener('click', () => {
                    const track = getActiveOrResumedTrack();
                    if (!track) {
                        showToast('Play a video first to queue ➕');
                        return;
                    }
                    addToQueue(track);
                });
            }
            if (npShareBtn) npShareBtn.addEventListener('click', shareActiveTrack);
            window._sonoraPlayYtmNext = () => {
                if (!isYtmActive) return false;
                if (ytmActivePlaylist.playlistId && ytmActivePlaylist.items.length) {
                    const curIdx = ytmActivePlaylist.items.findIndex(x => x && x.videoId === STATE.activeVideoId);
                    const nextPlItem = ytmActivePlaylist.items[(curIdx >= 0 ? curIdx + 1 : 0) % ytmActivePlaylist.items.length];
                    if (nextPlItem && nextPlItem.videoId) {
                        selectAndPlayInYtm({
                            id: `yt-${nextPlItem.videoId}`,
                            videoId: nextPlItem.videoId,
                            playlistId: ytmActivePlaylist.playlistId,
                            title: nextPlItem.title || nextPlItem.videoId,
                            category: 'Playlist',
                            channel: nextPlItem.channel || 'YouTube',
                            duration: nextPlItem.duration || '',
                            thumbnail: nextPlItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(nextPlItem.videoId)}/hqdefault.jpg`
                        }, false);
                        showToast(`Playing next in playlist: ${nextPlItem.title || nextPlItem.videoId}`);
                        return true;
                    }
                }
                if (ytmWatchNextActive && ytmWatchNextState.items.length) {
                    const nextItem = ytmWatchNextState.items.find(x => x && x.videoId && !x.isPlaylist && x.videoId !== STATE.activeVideoId) || ytmWatchNextState.items[0];
                    if (nextItem && nextItem.videoId) {
                        selectAndPlayInYtm({
                            id: nextItem.isPlaylist ? `ytpl-${nextItem.playlistId}` : `yt-${nextItem.videoId}`,
                            videoId: nextItem.videoId,
                            isPlaylist: Boolean(nextItem.isPlaylist && nextItem.playlistId),
                            playlistId: nextItem.playlistId || '',
                            title: nextItem.title || nextItem.videoId,
                            category: nextItem.channel || 'Up Next',
                            channel: nextItem.channel || 'YouTube',
                            views: nextItem.views || '',
                            published: nextItem.published || '',
                            duration: nextItem.duration || '',
                            thumbnail: nextItem.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(nextItem.videoId)}/hqdefault.jpg`
                        }, true);
                        showToast(`Playing Up Next: ${nextItem.title || nextItem.videoId}`);
                        return true;
                    }
                }
                return false;
            };

            if (npPrevBtn) {
                npPrevBtn.addEventListener('click', () => {
                    playPrevious();
                });
            }
            if (npNextBtn) {
                npNextBtn.addEventListener('click', () => {
                    playNext();
                });
            }
            if (npFullBtn) {
                npFullBtn.addEventListener('click', () => {
                    if (DOM.fullscreenBtn) DOM.fullscreenBtn.click();
                });
            }

            window._syncYouTubeMobileUI = renderYtmView;

            // YouTube-App Mobile Scroll Hide/Show Effect (anti-flicker: requires ample overflow + transition cooldown)
            if (feedEl) {
                let lastFeedScrollTop = 0;
                let chromeLockUntil = 0;
                feedEl.addEventListener('scroll', () => {
                    const now = Date.now();
                    if (window.innerWidth > 900 || !isYtmActive || currentSection === 'more') {
                        shell.classList.remove('is-scroll-chrome-hidden');
                        lastFeedScrollTop = feedEl.scrollTop || 0;
                        return;
                    }
                    const curTop = feedEl.scrollTop || 0;
                    const maxScroll = (feedEl.scrollHeight || 0) - (feedEl.clientHeight || 0);
                    const isHidden = shell.classList.contains('is-scroll-chrome-hidden');

                    // Ignore synthetic scroll clamping triggered by header/footer height transition
                    if (now < chromeLockUntil) {
                        lastFeedScrollTop = curTop;
                        return;
                    }

                    // Do not hide chrome on short lists where collapsing bars would clamp scrollTop back to 0 (prevents flicker)
                    if (!isHidden && maxScroll < 240) {
                        lastFeedScrollTop = curTop;
                        return;
                    }

                    const delta = curTop - lastFeedScrollTop;
                    if (curTop <= 16) {
                        if (isHidden) {
                            shell.classList.remove('is-scroll-chrome-hidden');
                            chromeLockUntil = now + 320;
                        }
                    } else if (delta > 16 && curTop > 56 && !isHidden) {
                        shell.classList.add('is-scroll-chrome-hidden');
                        chromeLockUntil = now + 320;
                    } else if (delta < -14 && isHidden) {
                        shell.classList.remove('is-scroll-chrome-hidden');
                        chromeLockUntil = now + 320;
                    }
                    lastFeedScrollTop = curTop;
                }, { passive: true });
            }

            // Default to Sonora (Premium) Mode on both web/desktop and mobile
            enterYtm();
            syncModeDropdownLabels();
            if (typeof window.__dismissSonoraSplash === 'function') {
                window.__dismissSonoraSplash();
            }
        })();

        // Background play helper (silent WAV audio keeps WebAudio / MediaSession alive on mobile)
        if (DOM.bgPlayBtn) {
            DOM.bgPlayBtn.addEventListener('click', () => {
                STATE.bgPlay = !STATE.bgPlay;
                DOM.bgPlayBtn.classList.toggle('active', STATE.bgPlay);
                if (STATE.bgPlay) {
                    if (!STATE.bgAudio) {
                        STATE.bgAudio = new Audio(getSilentWavUrl());
                        STATE.bgAudio.loop = true;
                        STATE.bgAudio.volume = 0.01;
                    }
                    STATE.bgAudio.play().catch(() => {});
                    showToast('Background Play: ON (Keeps media session active)');
                } else if (STATE.bgAudio) {
                    STATE.bgAudio.pause();
                    showToast('Background Play: OFF');
                }
            });
        }

        // Playlist Play All & Queue All
        if (DOM.playAllLibraryBtn) {
            DOM.playAllLibraryBtn.addEventListener('click', () => {
                const activeLib = getActiveLibrary();
                if (!activeLib || !activeLib.videos.length) {
                    showToast('This playlist has no tracks yet');
                    return;
                }
                const [first, ...rest] = activeLib.videos;
                STATE.queue = [...rest];
                saveState();
                playTrack(first);
                showToast(`Playing "${activeLib.name}" playlist!`);
            });
        }

        if (DOM.queueAllLibraryBtn) {
            DOM.queueAllLibraryBtn.addEventListener('click', () => {
                const activeLib = getActiveLibrary();
                if (!activeLib || !activeLib.videos.length) {
                    showToast('This playlist has no tracks yet');
                    return;
                }
                const existing = new Set(STATE.queue.map(q => q.videoId));
                const added = activeLib.videos.filter(v => !existing.has(v.videoId));
                STATE.queue.push(...added);
                saveState();
                renderQueue();
                showToast(`Added ${added.length} tracks to queue`);
            });
        }

        // Queue Clear & Shuffle
        if (DOM.clearQueueBtn) {
            DOM.clearQueueBtn.addEventListener('click', () => {
                STATE.queue = [];
                saveState();
                renderQueue();
                showToast('Queue cleared');
            });
        }

        if (DOM.shuffleQueueBtn) {
            DOM.shuffleQueueBtn.addEventListener('click', () => {
                for (let i = STATE.queue.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [STATE.queue[i], STATE.queue[j]] = [STATE.queue[j], STATE.queue[i]];
                }
                saveState();
                renderQueue();
                showToast('Queue shuffled 🔀');
            });
        }

        // Backup & Restore JSON
        if (DOM.exportSavedBtn) {
            DOM.exportSavedBtn.addEventListener('click', () => {
                const payload = {
                    version: 1,
                    exportedAt: new Date().toISOString(),
                    items: STATE.items,
                    customPlaylists: STATE.customPlaylists,
                    favorites: STATE.favorites,
                    queue: STATE.videoQueue,
                    videoQueue: STATE.videoQueue,
                    audioQueue: STATE.audioQueue
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `sonora-backup-${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast('Downloaded Sonora backup JSON ⬇️');
            });
        }

        if (DOM.importSavedInput) {
            DOM.importSavedInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    try {
                        const sanitizeTrack = (item) => {
                            if (!item || typeof item !== 'object') return null;
                            const vid = String(item.videoId || '').trim();
                            if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) return null;
                            const rawThumb = String(item.thumbnail || '').trim();
                            const safeThumb = /^https:\/\/[a-zA-Z0-9.-]+\//.test(rawThumb)
                                ? rawThumb
                                : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
                            return {
                                id: String(item.id || `yt-${vid}`).slice(0, 64),
                                videoId: vid,
                                title: String(item.title || `YouTube Video (${vid})`).slice(0, 200),
                                category: String(item.category || 'Saved').slice(0, 60),
                                channel: String(item.channel || 'YouTube').slice(0, 80),
                                duration: String(item.duration || '').slice(0, 20),
                                thumbnail: safeThumb
                            };
                        };
                        const sanitizeTrackList = (arr) => Array.isArray(arr) ? arr.map(sanitizeTrack).filter(Boolean).slice(0, 500) : [];
                        const parsed = JSON.parse(String(reader.result || '{}'));
                        if (Array.isArray(parsed)) {
                            STATE.items = sanitizeTrackList(parsed);
                        } else {
                            if (Array.isArray(parsed.items)) STATE.items = sanitizeTrackList(parsed.items);
                            if (Array.isArray(parsed.customPlaylists)) {
                                STATE.customPlaylists = parsed.customPlaylists
                                    .filter(p => p && typeof p === 'object')
                                    .slice(0, 50)
                                    .map(p => ({
                                        id: String(p.id || `lib-${Date.now()}`).slice(0, 64),
                                        name: String(p.name || 'Playlist').slice(0, 60),
                                        videos: sanitizeTrackList(p.videos)
                                    }));
                            }
                            if (Array.isArray(parsed.favorites)) {
                                STATE.favorites = parsed.favorites
                                    .map(f => typeof f === 'string' ? f.trim() : (f && typeof f.videoId === 'string' ? f.videoId.trim() : ''))
                                    .filter(vid => /^[a-zA-Z0-9_-]{11}$/.test(vid))
                                    .slice(0, 500);
                            }
                            if (Array.isArray(parsed.videoQueue)) {
                                STATE.videoQueue = sanitizeTrackList(parsed.videoQueue);
                            } else if (Array.isArray(parsed.queue)) {
                                STATE.videoQueue = sanitizeTrackList(parsed.queue);
                            }
                            if (Array.isArray(parsed.audioQueue)) STATE.audioQueue = sanitizeTrackList(parsed.audioQueue);
                        }
                        saveState();
                        renderAll();
                        showToast('Restored Sonora backup successfully! ⬆️');
                    } catch {
                        showToast('Invalid backup JSON file');
                    }
                    DOM.importSavedInput.value = '';
                };
                reader.readAsText(file);
            });
        }
    }

    function extractDeepLinkVideoId() {
        try {
            const params = new URLSearchParams(window.location.search);
            const rawParam = (params.get('v') || params.get('video') || params.get('id') || '').trim();
            if (!rawParam) return '';
            if (/^[a-zA-Z0-9_-]{11}$/.test(rawParam)) return rawParam;
            return getVideoId(rawParam);
        } catch {
            return '';
        }
    }

    // Handle direct video deep-link (?v=VIDEO_ID or ?video=VIDEO_ID or ?id=VIDEO_ID)
    async function handleDeepLinkVideoParam() {
        try {
            const videoId = extractDeepLinkVideoId();
            if (!videoId) return false;

            const allKnown = [...STATE.items, ...STATE.history];
            getAllLibraries().forEach(l => { if (l.videos) allKnown.push(...l.videos); });
            let track = allKnown.find(t => t && t.videoId === videoId);

            if (!track) {
                let title = `YouTube Track (${videoId})`;
                try {
                    const meta = await fetchVideoMeta(videoId);
                    if (meta && meta.title) title = meta.title;
                } catch {}
                track = {
                    id: `deeplink_${videoId}_${Date.now()}`,
                    videoId,
                    title,
                    artist: 'Shared via Sonora',
                    thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
                };
            }

            playTrack(track);
            showToast(`Playing shared track: "${track.title}" 🎧`);
            return true;
        } catch (err) {
            console.warn('[Sonora] Error handling deep-link video param:', err);
            return false;
        }
    }

    // Handle incoming Web Share Target URLs (from Android share sheet / YouTube app)
    async function handleIncomingSharedTarget() {
        try {
            const params = new URLSearchParams(window.location.search);
            const sharedUrl = params.get('url') || '';
            const sharedText = params.get('text') || '';
            const sharedTitle = params.get('title') || '';
            
            const raw = `${sharedUrl} ${sharedText} ${sharedTitle}`.trim();
            if (!raw) return;

            const videoId = getVideoId(sharedUrl) || getVideoId(sharedText) || getVideoId(raw);
            if (!videoId) return;

            // Clear query params from address bar cleanly without reloading
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);

            let title = (sharedTitle && !sharedTitle.startsWith('http')) 
                ? sharedTitle 
                : (sharedText && !sharedText.startsWith('http') && sharedText.length < 80 ? sharedText : `YouTube Track`);

            let artist = 'Shared from YouTube';

            // Attempt to fetch real oEmbed title
            try {
                const meta = await fetchVideoMeta(videoId);
                if (meta && meta.title) {
                    title = meta.title;
                }
            } catch (e) {}

            const track = {
                id: `shared_${videoId}_${Date.now()}`,
                videoId: videoId,
                title: title,
                artist: artist,
                thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
                sharedAt: new Date().toISOString()
            };

            STATE.items.unshift(track);
            saveState();
            renderAll();

            playTrack(track, true);
            showToast(`Imported & Playing: "${title}" 🎵`);
            return true;
        } catch (err) {
            console.warn('[Sonora] Error handling incoming shared target:', err);
            return false;
        }
    }

    // -------------------------------------------------------------------------
    // 6. INITIAL RUN
    // -------------------------------------------------------------------------
    
    async function initSonoraRegionalSpotlight() {
        if (!window.ArcadeAmbient) return;
        const timeVibe = window.ArcadeAmbient.getTimeVibe();
        const fallbackGeo = window.ArcadeAmbient.getLocationFromTimezone();
        updateSpotlightUI(fallbackGeo, timeVibe);

        const geo = await window.ArcadeAmbient.resolveGeo();
        if (geo && geo.city !== fallbackGeo.city) {
            updateSpotlightUI(geo, timeVibe);
        }
    }

    let spotlightDismissTimer = null;
    let isSpotlightDismissed = false;

    function dismissSpotlightBar(bar) {
        isSpotlightDismissed = true;
        if (spotlightDismissTimer) {
            clearTimeout(spotlightDismissTimer);
            spotlightDismissTimer = null;
        }
        if (!bar) return;
        bar.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
        bar.style.opacity = '0';
        bar.style.transform = 'translateY(-6px)';
        setTimeout(() => {
            bar.style.display = 'none';
        }, 350);
    }

    function updateSpotlightUI(geo, timeVibe) {
        if (!window.ArcadeAmbient) return;
        const spotlight = window.ArcadeAmbient.getRegionalSpotlight(geo, timeVibe);
        STATE.regionalSpotlightId = spotlight.libId;
        renderLibraryTabs();

        const bar = document.getElementById('regionalSpotlightBar');
        const tag = document.getElementById('spotlightTag');
        const text = document.getElementById('spotlightText');
        const btn = document.getElementById('spotlightSwitchBtn');

        if (bar && tag && text && !isSpotlightDismissed) {
            tag.textContent = spotlight.badgeText || '📍 SPOTLIGHT';
            const locName = (geo.city && geo.city !== 'Cyber City' && geo.city !== 'India') ? geo.city : 'you';
            text.innerHTML = `Trending near ${escapeHtml(locName)}: <strong>${escapeHtml(spotlight.title)}</strong>`;
            bar.style.opacity = '1';
            bar.style.transform = 'translateY(0)';
            bar.style.display = 'flex';

            if (!spotlightDismissTimer) {
                spotlightDismissTimer = setTimeout(() => {
                    dismissSpotlightBar(bar);
                }, 10000);
            }

            if (btn && !btn._hasSpotlightListener) {
                btn._hasSpotlightListener = true;
                btn.addEventListener('click', () => {
                    const matchedLib = getAllLibraries().find(l => l.id === spotlight.libId);
                    if (matchedLib) {
                        STATE.activeLibraryId = matchedLib.id;
                        renderLibraryTabs();
                        renderLibrary();
                        if (matchedLib.videos && matchedLib.videos.length > 0) {
                            playTrack(matchedLib.videos[0]);
                        }
                    }
                    dismissSpotlightBar(bar);
                });
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        // Immediately claim active Sonora session on entry so any other open Sonora tab stops playing
        claimSonoraSession('page_enter');

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistration().then(reg => {
                if (reg) reg.update().catch(() => {});
            }).catch(() => {});
        }
        loadStorage();
        const initialDeepLinkId = extractDeepLinkVideoId();
        if (initialDeepLinkId) {
            STATE.activeVideoId = initialDeepLinkId;
            STATE.activeTrack = null;
        }
        if (STATE.experienceMode === 'audio') {
            STATE.activeLibraryId = STATE.activeAudioLibraryId || 'audio-trending-now';
        }
        syncExperienceModeUI();
        loadFromIndexedDB().then(idbData => {
            if (idbData && (!STATE.items.length && Array.isArray(idbData.items) && idbData.items.length)) {
                STATE.items = idbData.items;
            }
            if (idbData && (!STATE.customPlaylists.length && Array.isArray(idbData.customPlaylists) && idbData.customPlaylists.length)) {
                STATE.customPlaylists = idbData.customPlaylists;
            }
            hydratePlaceholderTitles();
            renderAll();
        });
        hydratePlaceholderTitles();
        initEvents();
        loadLibraries().then(async () => {
            // URL Library Parameter Support (?lib=karan-aujla)
            try {
                const urlParams = new URLSearchParams(window.location.search);
                const libParam = urlParams.get('lib');
                if (libParam) {
                    const matched = getAllLibraries().find(l => l.id === libParam || l.id === `default-${libParam}` || l.name.toLowerCase().includes(libParam.toLowerCase()));
                    if (matched) {
                        STATE.activeLibraryId = matched.id;
                        renderLibraryTabs();
                        renderLibrary();
                    }
                }
            } catch (e) {}

            // Regional Spotlight Init
            try {
                if (window.ArcadeAmbient) {
                    initSonoraRegionalSpotlight();
                }
            } catch (e) {}

            const wasDeepLinked = await handleDeepLinkVideoParam();
            if (wasDeepLinked) return;

            const wasHandled = await handleIncomingSharedTarget();
            if (wasHandled) return;

            if (STATE.activeVideoId && DOM.playerContainer) {
                const allKnown = [...STATE.items, ...STATE.history];
                getAllLibraries().forEach(l => { if (l.videos) allKnown.push(...l.videos); });
                const track = allKnown.find(t => t.videoId === STATE.activeVideoId) || {
                    videoId: STATE.activeVideoId,
                    title: `YouTube Video · ${STATE.activeVideoId}`,
                    thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(STATE.activeVideoId)}/hqdefault.jpg`
                };
                STATE.activeTrack = track;
                const stage = DOM.playerStage || DOM.playerContainer;
                stage.innerHTML = `
                    <button type="button" class="resume-poster" aria-label="Resume last track">
                        <img class="resume-thumb" src="${escapeHtml(getPrimaryThumbnail(track))}" alt="" referrerpolicy="no-referrer">
                        <span class="resume-overlay">▶ <strong>Tap to resume</strong><small>${escapeHtml(track.title)}</small></span>
                    </button>`;
                const resumeImg = stage.querySelector('.resume-thumb');
                attachThumbnailFallback(resumeImg, track.videoId);
                stage.querySelector('.resume-poster').addEventListener('click', () => playTrack(track));
                if (DOM.nowPlayingTitle) DOM.nowPlayingTitle.textContent = track.title;
                if (DOM.fsNowPlaying) DOM.fsNowPlaying.textContent = track.title;
                if (DOM.nowPlayingSub) DOM.nowPlayingSub.textContent = 'Last played · tap the player to resume';
                syncExperienceModeUI();
            }
        });

        // Sonora presence heartbeat to ensure no secondary mini players are created in other tabs or frames
        setInterval(() => {
            if (STATE.activeTrack && STATE.activeVideoId) {
                try {
                    localStorage.setItem('sonora_tab_active', String(Date.now()));
                } catch {}
            }
        }, 2000);
        window.addEventListener('beforeunload', () => {
            try {
                localStorage.removeItem('sonora_tab_active');
            } catch {}
        });
    });
})();
