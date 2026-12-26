// The value of the `__AGENT_BRIDGE__` define of an app: `--env.agentBridge` turns the in-app agent bridge on,
// and it is refused for a release build (see agents/agent-bridge.md).
function defineAgentBridge(env = {}, { releaseFlags = ['production'] } = {}) {
    if (!env.agentBridge) {
        return false;
    }
    const release = releaseFlags.filter((flag) => env[flag]);
    if (release.length) {
        throw new Error(`--env.agentBridge cannot be used with ${release.map((flag) => `--env.${flag}`).join(', ')}: the agent bridge is for development builds only`);
    }
    return true;
}

module.exports = { defineAgentBridge };
