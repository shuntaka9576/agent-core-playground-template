import * as cdk from "aws-cdk-lib";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";

export interface GlobalDnsStackProps extends cdk.StackProps {
  domainName: string;
  hostedZoneIdParameterName: string;
}

export class GlobalDnsStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: GlobalDnsStackProps) {
    super(scope, id, props);

    const hostedZone = new route53.PublicHostedZone(this, "HostedZone", {
      zoneName: props.domainName,
    });

    new ssm.StringParameter(this, "HostedZoneIdParameter", {
      parameterName: props.hostedZoneIdParameterName,
      stringValue: hostedZone.hostedZoneId,
    });

    new cdk.CfnOutput(this, "NameServers", {
      value: cdk.Fn.join(", ", hostedZone.hostedZoneNameServers ?? []),
      description: "NSレコードをドメインレジストラに設定してください",
    });
  }
}
