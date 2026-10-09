-- Grant Admin Access to veermomaya49@gmail.com
-- Run this in Supabase SQL Editor

-- Grant admin role to your account
INSERT INTO public.user_roles (user_id, role)
VALUES ('121eb0d1-a221-4564-9594-d9373acfc687', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';

-- Verify the change
SELECT 
  u.id,
  u.email,
  ur.role,
  ur.created_at
FROM auth.users u
LEFT JOIN public.user_roles ur ON u.id = ur.user_id
WHERE u.email = 'veermomaya49@gmail.com';
