const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
    console.error("Missing URL or Key in .env.local");
    process.exit(1);
}

async function testConnection() {
    console.log("Testing connection to Supabase via raw REST...");
    
    try {
        const res = await fetch(`${url}/rest/v1/users?select=*&limit=1`, {
            headers: {
                'apikey': key,
                'Authorization': `Bearer ${key}`
            }
        });
        
        const data = await res.text();
        
        if (!res.ok) {
            console.error("\n❌ Database Connection Failed!");
            console.error(`Status: ${res.status}`);
            console.error("Error details:", data);
        } else {
            console.log("\n✅ Database Connection Successful!");
            console.log("Data retrieved:", data);
        }
    } catch (err) {
        console.error("\n❌ Network Request Failed!");
        console.error(err);
    }
}

testConnection();
