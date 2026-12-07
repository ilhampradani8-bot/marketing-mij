import { ALLOWED_CHANNEL_IDS } from './config.js';

const BUFFER_API_URL = 'https://api.buffer.com';

/**
 * Mengirim postingan ke Buffer GraphQL API (CreatePostInput).
 * Mendukung single post, utas (thread), dan lampiran gambar (URL HTTPS publik).
 */
export async function publishToBuffer({ token, channelId, posts, mediaUrl = '', topicTag = '' }) {
  if (!token) {
    throw new Error('BUFFER_API_TOKEN belum dikonfigurasi di Worker secrets.');
  }
  if (!ALLOWED_CHANNEL_IDS.has(channelId)) {
    throw new Error(`Channel ID ${channelId} tidak masuk whitelist 2 akun Threads.`);
  }

  const cleanPosts = posts.map((p) => String(p).trim()).filter(Boolean);
  if (cleanPosts.length === 0) {
    throw new Error('Isi postingan kosong.');
  }

  const assets = [];
  if (mediaUrl && String(mediaUrl).trim() !== '') {
    assets.push({
      image: {
        url: String(mediaUrl).trim(),
      },
    });
  }

  const input = {
    channelId,
    text: cleanPosts[0],
    schedulingType: 'automatic',
    mode: 'shareNow',
    saveToDraft: false,
    needsApproval: false,
    assets,
    source: 'mij-marketing-worker',
  };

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

  const mutation = `
    mutation CreateThreadsPost($input: CreatePostInput!) {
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
  if (!result || result.__typename === 'MutationError') {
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
