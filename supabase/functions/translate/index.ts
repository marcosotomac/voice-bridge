// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.

// We will use a standard public proxy for translation, similar to what deep_translator does in Python.
// For production, a paid API key like Google Cloud Translate, DeepL, or AWS Translate should be used.
// Here we use a known public endpoint structure often used by free open source libraries for Google Translate. 

const CACHE = new Map<string, string>();

function getCacheKey(text: string, sourceLat: string, targetLang: string) {
  return `${sourceLat}:${targetLang}:${text}`;
}

async function translateText(text: string, sourceLang: string, targetLang: string): Promise<string> {
  if (sourceLang === targetLang) return text;
  
  const cacheKey = getCacheKey(text, sourceLang, targetLang);
  if (CACHE.has(cacheKey)) {
    return CACHE.get(cacheKey)!;
  }

  try {
    // A common public endpoint trick (must be used responsibly, for demo purposes)
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    
    // The response is a nested array. The first element is an array of sentence translations.
    let translatedText = '';
    if (data && data[0] && Array.isArray(data[0])) {
      for (const sent of data[0]) {
         if (sent[0]) translatedText += sent[0];
      }
    }
    
    if (translatedText) {
      // Keep cache small to avoid memory leaks in Edge Function
      if (CACHE.size > 500) CACHE.clear(); 
      CACHE.set(cacheKey, translatedText.trim());
      return translatedText.trim();
    }
    return text;
  } catch (err) {
    console.error("Translation error:", err);
    return text; // Fallback to original text
  }
}

Deno.serve(async (req: Request) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      }
    })
  }

  try {
    const { text, source_lang, target_lang } = await req.json()

    if (!text || !source_lang || !target_lang) {
      return new Response(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { "Content-Type": "application/json", 'Access-Control-Allow-Origin': '*' },
      })
    }

    const translated_text = await translateText(text, source_lang, target_lang)

    return new Response(
      JSON.stringify({ 
        original_text: text,
        translated_text,
        source_lang,
        target_lang
      }),
      { 
        headers: { "Content-Type": "application/json", 'Access-Control-Allow-Origin': '*' } 
      }
    )
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { 
        status: 500,
        headers: { "Content-Type": "application/json", 'Access-Control-Allow-Origin': '*' } 
      }
    )
  }
})
