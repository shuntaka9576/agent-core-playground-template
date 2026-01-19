const STAGE_NAMES = ["dev", "prd"] as const;
type StageName = (typeof STAGE_NAMES)[number];

export interface AppParameter {
  projectName: { long: string; short: string };
  stageName: { long: StageName; short: string };
  github: { owner: string; repo: string };
  cdkEnv: { account: string };
  fqdn: string;
  domain: { ui: string };
  ssm: {
    globalDns: { hostedZoneId: string };
    tokyo: { certificateArn: string };
    agentCore: { runtimeArn: string };
    ecs: {
      clusterName: string;
      subnetIdA: string;
      subnetIdB: string;
      subnetIdC: string;
      securityGroup: string;
      targetGroupArn: string;
      taskExecutionRoleArn: string;
      taskRoleArn: string;
      ecrRepositoryUri: string;
      logGroupName: string;
    };
  };
}

const stageNameMap: { [key in StageName]: { long: StageName; short: string } } = {
  dev: { long: "dev", short: "d" },
  prd: { long: "prd", short: "p" },
};

const commonParameters = {
  projectName: {
    long: "agent-core-playground",
    short: "acp",
  },
  github: {
    owner: "owner",
    repo: "repo",
  },
};

const stageConfig: {
  [key in StageName]: Omit<AppParameter, "cdkEnv" | "ssm">;
} = {
  dev: {
    ...commonParameters,
    stageName: stageNameMap.dev,
    fqdn: "example.com", // TODO: 実際のドメインに変更
    domain: {
      ui: "ui.example.com", // TODO: 実際のドメインに変更
    },
  },
  prd: {
    ...commonParameters,
    stageName: stageNameMap.prd,
    fqdn: "example.com", // TODO: 実際のドメインに変更
    domain: {
      ui: "agent.example.com", // TODO: 実際のドメインに変更
    },
  },
};

const isEnv = (value: string): value is StageName => {
  return (STAGE_NAMES as readonly string[]).includes(value);
};

export const getConfig = (stageName: string): AppParameter => {
  if (!isEnv(stageName)) {
    throw new Error(`Invalid stage name: ${stageName}. Must be one of: ${STAGE_NAMES.join(", ")}`);
  }

  const config = stageConfig[stageName];
  const account = process.env.CDK_DEFAULT_ACCOUNT;

  if (!account) {
    throw new Error("CDK_DEFAULT_ACCOUNT is not set");
  }

  const ssmPrefix = `/${config.stageName.long}/${config.projectName.long}`;

  return {
    ...config,
    cdkEnv: {
      account,
    },
    ssm: {
      globalDns: {
        hostedZoneId: `${ssmPrefix}/global-dns/hosted-zone-id`,
      },
      tokyo: {
        certificateArn: `${ssmPrefix}/tokyo/certificate-arn`,
      },
      agentCore: {
        runtimeArn: `${ssmPrefix}/agent-core/runtime-arn`,
      },
      ecs: {
        clusterName: `${ssmPrefix}/ecs/cluster-name`,
        subnetIdA: `${ssmPrefix}/ecs/subnet-id-a`,
        subnetIdB: `${ssmPrefix}/ecs/subnet-id-b`,
        subnetIdC: `${ssmPrefix}/ecs/subnet-id-c`,
        securityGroup: `${ssmPrefix}/ecs/security-group`,
        targetGroupArn: `${ssmPrefix}/ecs/target-group-arn`,
        taskExecutionRoleArn: `${ssmPrefix}/ecs/task-execution-role-arn`,
        taskRoleArn: `${ssmPrefix}/ecs/task-role-arn`,
        ecrRepositoryUri: `${ssmPrefix}/ecs/ecr-repository-uri`,
        logGroupName: `${ssmPrefix}/ecs/log-group-name`,
      },
    },
  };
};
