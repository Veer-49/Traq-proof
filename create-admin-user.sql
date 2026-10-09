-- Create Admin User with Direct Login
-- Run this in Supabase SQL Editor
-- This creates an admin user with email: admin@traqproof.com and password: TraqproofVeer@123

-- Step 1: Create the user in Supabase Auth
-- Note: You need to use the Supabase Dashboard UI or API for this step
-- Go to Authentication → Users → Add User
-- Email: admin@traqproof.com
-- Password: TraqproofVeer@123
-- Auto-confirm user: Yes

-- Step 2: Grant admin role to this user
-- Replace 'YOUR_ADMIN_USER_ID' with the user ID from the Users table after creating the account
INSERT INTO public.user_roles (user_id, role)
VALUES ('YOUR_ADMIN_USER_ID', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';

-- Step 3: Verify the admin role
SELECT 
  u.id,
  u.email,
  ur.role,
  ur.created_at
FROM auth.users u
LEFT JOIN public.user_roles ur ON u.id = ur.user_id
WHERE u.email = 'admin@traqproof.com';

-- Alternative: If you already have a user account and want to make it admin
-- Replace 'EXISTING_USER_ID' with your current user ID
UPDATE public.user_roles 
SET role = 'admin' 
WHERE user_id = 'EXISTING_USER_ID';
