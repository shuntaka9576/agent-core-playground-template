local stageName = 'dev';
local projectName = 'agent-core-playground';

{
  serviceName: 'd-acp-ui',

  ssm: {
    ecs: {
      clusterName: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/cluster-name` }}',
      subnetIdA: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/subnet-id-a` }}',
      subnetIdB: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/subnet-id-b` }}',
      subnetIdC: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/subnet-id-c` }}',
      securityGroup: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/security-group` }}',
      targetGroupArn: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/target-group-arn` }}',
      taskExecutionRoleArn: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/task-execution-role-arn` }}',
      taskRoleArn: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/task-role-arn` }}',
      ecrRepositoryUri: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/ecr-repository-uri` }}',
      logGroupName: '{{ ssm `/' + stageName + '/' + projectName + '/ecs/log-group-name` }}',
    },
    agentCore: {
      runtimeArnParam: '/' + stageName + '/' + projectName + '/agent-core/runtime-arn',
    },
  },
}
