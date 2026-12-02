const bcrypt=require('bcryptjs');
const password=process.argv[2];
if(!password||password.length<14){console.error('Use a password of at least 14 characters.');process.exit(1);}
console.log(bcrypt.hashSync(password,12));
