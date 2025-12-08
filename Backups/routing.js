module.exports = function (client, channel, CDR, ivr, queue) {

  return async function routeHandler(type, value) {

    CDR.startNode(type);

    switch (type) {

      case "ivr":
        await ivr.handleIVR(value, client, channel, CDR, routeHandler);
        break;

      case "queue":
        await queue.dialQueueMembers(value, client, channel, CDR);
        break;

      case "extension":
        await channel.originate({ endpoint: `SIP/${value}`, app: "callcenter-app" });
        break;

      case "callforward":
        await channel.originate({ endpoint: `SIP/${value}`, app: "callcenter-app" });
        break;

      case "voicemail":
        await channel.play({ media: "sound:beep" });
        CDR.startNode("voicemail");

        await channel.record({
          name: `vm_${Date.now()}`,
          format: "wav",
          maxDurationSeconds: 120
        });

        CDR.endNode("voicemail");
        break;

      case "play":
        await channel.play({ media: `sound:ConVox/${value}` });
        break;

      case "sms":
        console.log("SMS Sent:", value);
        break;

      case "callback":
        console.log("Callback stored");
        break;

      case "ip":
        await channel.originate({ endpoint: `SIP/${value}`, app: "callcenter-app" });
        break;
case "process":
  CDR.process = value;
  await queue.dialProcessAgent(value, client, channel, CDR);
  break;

      case "complete":
        await channel.play({ media: "sound:goodbye" });
        await channel.hangup();
        break;

      default:
        await channel.play({ media: "sound:invalid" });
        await channel.hangup();
    }

    CDR.endNode(type);
  };
};
