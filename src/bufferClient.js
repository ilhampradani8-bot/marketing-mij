import { ALLOWED_CHANNEL_IDS } from './config.js';

const BUFFER_API_URL = 'https://api.buffer.com';

/**
 * Mengirim postingan ke Buffer GraphQL API (CreatePostInput).
 * Mendukung Threads (single/thread + topic + image), Instagram (wajib image), Facebook Page, dan X/Twitter.
 */
export async function publishToBuffer({ token, channelId, service = 'threads', posts, mediaUrl = '', mediaUrls = [], topicTag = '', videoTitle = '', youtubeType = 'short', facebookType = 'post', instagramType = 'post', firstComment = '', dueAt = null }) {
  if (!token) {
    throw new Error('Buffer API token belum dikonfigurasi.');
  }
  if (!ALLOWED_CHANNEL_IDS.has(channelId)) {
    throw new Error(`Channel ID ${channelId} tidak masuk whitelist.`);
  }

  const cleanPosts = posts.map((p) => String(p).trim()).filter(Boolean);
  if (cleanPosts.length === 0) {
    throw new Error('Isi postingan kosong.');
  }

  const rawUrls = Array.isArray(mediaUrls) && mediaUrls.length > 0
    ? mediaUrls
    : (mediaUrl && String(mediaUrl).trim() !== '' ? [String(mediaUrl).trim()] : []);

  const assets = [];
  for (const u of rawUrls) {
    const cleanUrl = String(u || '').trim();
    if (!cleanUrl) continue;
    const isVideo = /\.(mp4|mov|webm)(\?|$)/i.test(cleanUrl);
    assets.push(
      isVideo
        ? { video: { url: cleanUrl } }
        : { image: { url: cleanUrl } }
    );
  }

  const input = {
    channelId,
    text: cleanPosts[0],
    schedulingType: 'automatic',
    mode: dueAt ? 'customScheduled' : 'shareNow',
    ...(dueAt ? { dueAt } : {}),
    saveToDraft: false,
    needsApproval: false,
    assets,
    source: 'mij-marketing-utm',
  };

  if (service === 'threads') {
    const threadsMeta = {};
    if (cleanPosts.length > 1) {
      threadsMeta.thread = cleanPosts.map((t, idx) => ({
        text: t,
        assets: idx === 0 ? assets : [],
      }));
    }
    if (topicTag && String(topicTag).trim() !== '') {
      threadsMeta.topic = String(topicTag).replace(/^#/, '').trim().slice(0, 50);
    }
    if (Object.keys(threadsMeta).length > 0) {
      input.metadata = { threads: threadsMeta };
    }
  } else if (service === 'instagram') {
    if (assets.length === 0) {
      throw new Error('Instagram wajib menyertakan minimal 1 foto/video.');
    }
    const igMeta = {
      type: instagramType === 'reel' ? 'reel' : 'post',
      shouldShareToFeed: true,
    };
    input.metadata = {
      instagram: igMeta,
    };
  } else if (service === 'facebook') {
    input.metadata = {
      facebook: {
        type: facebookType === 'reel' ? 'reel' : 'post',
      },
    };
  } else if (service === 'twitter' && cleanPosts.length > 1) {
    input.metadata = {
      twitter: {
        thread: cleanPosts.map((t, idx) => ({
          text: t,
          assets: idx === 0 ? assets : [],
        })),
      },
    };
  } else if (service === 'googlebusiness') {
    input.metadata = {
      google: {
        type: 'whats_new',
        detailsWhatsNew: {
          button: 'learn_more',
          link: 'https://mijdigital.my',
        },
      },
    };
  } else if (service === 'youtube') {
    input.metadata = {
      youtube: {
        title: String(videoTitle || cleanPosts[0].split('\n')[0] || 'MIJ Digital').slice(0, 95),
        type: youtubeType === 'regularVideo' ? 'regularVideo' : 'short',
        categoryId: '28',
        privacy: 'public',
        madeForKids: false,
        notifySubscribers: true,
      },
    };
  }

  const mutation = `
    mutation CreateSocialPost($input: CreatePostInput!) {
      createPost(input: $input) {
        __typename
        ... on PostActionSuccess {
          post {
            id
            status
            text
            error {
              message
            }
          }
        }
        ... on MutationError {
          message
        }
        ... on InvalidInputError {
          message
        }
        ... on LimitReachedError {
          message
        }
        ... on UnexpectedError {
          message
        }
      }
    }
  `;

  const res = await fetch(BUFFER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: mutation,
      variables: { input },
    }),
  });

  const data = await res.json();
  if (!res.ok || data.errors?.length) {
    const errMsg = data.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Buffer API error: ${errMsg}`);
  }

  const result = data?.data?.createPost;
  if (!result || !result.post) {
    throw new Error(`Buffer createPost gagal: ${result?.message || JSON.stringify(data)}`);
  }

  return result.post;
}

/**
 * Mengecek status akhir postingan di Buffer (sending, sent, atau error).
 */
export async function getBufferPostStatus({ token, postId }) {
  if (!token || !postId) return null;
  const query = `
    query GetPostStatus($id: PostId!) {
      post(input: { id: $id }) {
        id
        status
        sentAt
        externalLink
        error {
          message
        }
      }
    }
  `;
  const res = await fetch(BUFFER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { id: postId } }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.data?.post || null;
}
