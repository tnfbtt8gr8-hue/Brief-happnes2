module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).end(JSON.stringify({
    ok: true,
    name: 'Analyst Team Workspace',
    version: '6.0.0',
    seededContent: false,
    purpose: 'empty team workspace for structured information requirements, evidence linking, assessment, warning and refinement cycle'
  }));
};
