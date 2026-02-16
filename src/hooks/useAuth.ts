'use client';

import { usePrivy } from '@privy-io/react-auth';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { User } from '@/types';

export function useAuth() {
  const privy = usePrivy();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function syncUser() {
      if (!privy.authenticated || !privy.user) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        // Check if user exists in our database
        const { data: existingUser, error: fetchError } = await supabase
          .from('users')
          .select('*')
          .eq('privy_user_id', privy.user.id)
          .single();

        if (existingUser) {
          setUser(existingUser);
        } else if (fetchError?.code === 'PGRST116') {
          // User doesn't exist, create them
          const { data: newUser, error: createError } = await supabase
            .from('users')
            .insert({
              privy_user_id: privy.user.id,
              email: privy.user.email?.address,
              username: privy.user.email?.address?.split('@')[0] || `user_${Date.now()}`,
              points: 0,
              level: 1,
            })
            .select()
            .single();

          if (createError) {
            console.error('Error creating user:', createError);
          } else {
            setUser(newUser);
          }
        }
      } catch (error) {
        console.error('Error syncing user:', error);
      } finally {
        setLoading(false);
      }
    }

    syncUser();
  }, [privy.authenticated, privy.user]);

  return {
    user,
    loading: loading || privy.ready === false,
    authenticated: privy.authenticated,
    login: privy.login,
    logout: privy.logout,
    privyUser: privy.user,
  };
}
