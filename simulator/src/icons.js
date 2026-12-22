// Original neutral service symbols. Conceptual nodes retain text glyphs.
const awsIcons = {
  dns:'Amazon-Route-53', cf:'Amazon-CloudFront', s3:'Amazon-Simple-Storage-Service',
  origin:'Amazon-CloudFront', alb:'Elastic-Load-Balancing', ec2a:'Amazon-EC2', ec2b:'Amazon-EC2',
  redis:'Amazon-ElastiCache', redisrestore:'Amazon-ElastiCache', db:'Amazon-RDS', standby:'Amazon-RDS', proxy:'Amazon-RDS', pitr:'Amazon-RDS',
  cognito:'Amazon-Cognito', bus:'Amazon-EventBridge', secrule:'Amazon-EventBridge', seclogs:'Amazon-CloudWatch', queue:'Amazon-Simple-Queue-Service', targetdlq:'Amazon-Simple-Queue-Service', consumerdlq:'Amazon-Simple-Queue-Service',
  dispatcher:'AWS-Lambda', workflow:'AWS-Step-Functions', ses:'Amazon-Simple-Email-Service', asg:'Amazon-EC2-Auto-Scaling',
  cw:'Amazon-CloudWatch', canary:'Amazon-CloudWatch', sns:'Amazon-Simple-Notification-Service', budget:'AWS-Budgets', anomaly:'AWS-Cost-Explorer',
  pipeline:'AWS-CodePipeline', build:'AWS-CodeBuild', image:'Amazon-EC2-Image-Builder', backup:'AWS-Backup',
  trail:'AWS-CloudTrail', guard:'Amazon-GuardDuty', inspector:'Amazon-Inspector', hub:'AWS-Security-Hub', config:'AWS-Config', kms:'AWS-Key-Management-Service'
};
export function iconMarkup(id, node) {
  const name = awsIcons[id];
  return name ? `<image class="service-icon" x="10" y="12" width="32" height="32" href="assets/service-symbols/${name}.svg" aria-hidden="true"/>` : `<text class="glyph" x="26" y="33" text-anchor="middle">${node.glyph}</text>`;
}
export const iconIds = Object.keys(awsIcons);
