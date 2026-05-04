module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).end(JSON.stringify({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    providers: ['google', 'linkedin_oidc'],
    demoFallback: !(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY)
  }));
};
