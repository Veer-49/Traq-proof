import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/create-admin")({
  server: {
    handlers: {
      GET: async () => {
        try {
          // Create admin user
          const { data: userData, error: userError } = await supabaseAdmin.auth.admin.createUser({
            email: "admin@traqproof.com",
            password: "TraqproofVeer@123",
            email_confirm: true,
          });

          if (userError) {
            if (userError.message.includes("already exists")) {
              // User already exists, just update role
              const { data: existingUser } = await supabaseAdmin.auth.admin.listUsers();
              const adminUser = existingUser.users.find(u => u.email === "admin@traqproof.com");
              
              if (adminUser) {
                await supabaseAdmin
                  .from("user_roles")
                  .upsert({ user_id: adminUser.id, role: "admin" });
                
                return new Response(
                  JSON.stringify({ success: true, message: "Admin role updated for existing user" }),
                  { headers: { "Content-Type": "application/json" } }
                );
              }
            }
            throw userError;
          }

          // Grant admin role
          if (userData.user) {
            await supabaseAdmin
              .from("user_roles")
              .upsert({ user_id: userData.user.id, role: "admin" });
          }

          return new Response(
            JSON.stringify({ 
              success: true, 
              message: "Admin user created successfully",
              email: "admin@traqproof.com",
              password: "TraqproofVeer@123"
            }),
            { headers: { "Content-Type": "application/json" } }
          );
        } catch (error) {
          return new Response(
            JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }
      },
    },
  },
});
