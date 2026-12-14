const { getLastDevOtp } = require('../src/services/MailService');

// Full login flow: password step + OTP verify (dev OTP captured in-process).
async function loginWithOtp(agent, credentials) {
  const step1 = await agent.post('/api/auth/login').send(credentials);
  if (step1.statusCode !== 200) return step1;
  const code = getLastDevOtp(step1.body.email, 'login');
  return agent.post('/api/auth/otp/verify').send({
    email: step1.body.email,
    purpose: 'login',
    code,
  });
}

module.exports = { loginWithOtp, getLastDevOtp };
