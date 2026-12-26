import { useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
export function useAuth() {
 const [session,setSession]=useState<Session|null>(null); const [user,setUser]=useState<User|null>(null); const [loading,setLoading]=useState(true);
 useEffect(()=>{ let alive=true; supabase.auth.getSession().then(({data,error})=>{if(!alive)return;if(error)console.error(error.message);setSession(data.session);setUser(data.session?.user??null);setLoading(false);}); const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setUser(next?.user??null);setLoading(false);}); return()=>{alive=false;subscription.unsubscribe();}; },[]);
 return {session,user,loading};
}
