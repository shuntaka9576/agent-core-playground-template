local ssmParams = import 'ssm-params.jsonnet';
local imageTag = import 'image-tag.jsonnet';

{
  containerDefinitions: [
    {
      cpu: 0,
      dockerLabels: {},
      environment: [
        {
          name: 'AWS_REGION',
          value: 'ap-northeast-1',
        },
        {
          name: 'SSM_PARAM_AGENT_RUNTIME_ARN',
          value: ssmParams.ssm.agentCore.runtimeArnParam,
        },
      ],
      essential: true,
      image: ssmParams.ssm.ecs.ecrRepositoryUri + ':' + imageTag.tag,
      logConfiguration: {
        logDriver: 'awslogs',
        options: {
          'awslogs-group': ssmParams.ssm.ecs.logGroupName,
          'awslogs-region': 'ap-northeast-1',
          'awslogs-stream-prefix': ssmParams.serviceName,
        },
      },
      name: 'streamlit',
      portMappings: [
        {
          appProtocol: '',
          containerPort: 8501,
          hostPort: 8501,
          protocol: 'tcp',
        },
      ],
      versionConsistency: '',
    },
  ],
  cpu: '512',
  executionRoleArn: ssmParams.ssm.ecs.taskExecutionRoleArn,
  family: ssmParams.serviceName,
  ipcMode: '',
  memory: '1024',
  networkMode: 'awsvpc',
  pidMode: '',
  requiresCompatibilities: [
    'FARGATE',
  ],
  runtimePlatform: {
    cpuArchitecture: 'ARM64',
    operatingSystemFamily: 'LINUX',
  },
  taskRoleArn: ssmParams.ssm.ecs.taskRoleArn,
}
