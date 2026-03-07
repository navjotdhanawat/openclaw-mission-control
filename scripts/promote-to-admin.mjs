// Script to promote user to admin role
import { getDb, getUserByEmail } from "../src/lib/db.js";

const email = "admin@screws.local";

try {
  const db = getDb();
  
  // Update user role to admin
  const result = db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  
  if (result.changes > 0) {
    console.log(`✅ Successfully promoted user with email "${email}" to admin role`);
    
    // Verify the change
    const user = getUserByEmail(email);
    if (user) {
      console.log(`\nUser details:`);
      console.log(`- Username: ${user.username}`);
      console.log(`- Email: ${user.email}`);
      console.log(`- Role: ${user.role}`);
    }
  } else {
    console.log(`❌ No user found with email "${email}"`);
  }
} catch (error) {
  console.error("Error:", error);
}
