output "region" {
  description = "AWS region."
  value       = var.region
}

output "vpc_a_id" {
  description = "VPC A ID."
  value       = aws_vpc.vpc_a.id
}

output "vpc_b_id" {
  description = "VPC B ID."
  value       = aws_vpc.vpc_b.id
}

output "public_subnet_id" {
  description = "Public subnet (VPC A) ID."
  value       = aws_subnet.public_a.id
}

output "private_a_subnet_id" {
  description = "Private subnet (VPC A) ID."
  value       = aws_subnet.private_a.id
}

output "private_b_subnet_id" {
  description = "Private subnet (VPC B) ID."
  value       = aws_subnet.private_b.id
}

output "rt_a_public_id" {
  description = "Route table ewb-rt-a-public ID."
  value       = aws_route_table.rt_a_public.id
}

output "rt_a_private_id" {
  description = "Route table ewb-rt-a-private ID."
  value       = aws_route_table.rt_a_private.id
}

output "rt_b_private_id" {
  description = "Route table ewb-rt-b-private ID."
  value       = aws_route_table.rt_b_private.id
}

output "sg_bastion_id" {
  description = "Bastion security group ID."
  value       = aws_security_group.bastion.id
}

output "sg_app_a_id" {
  description = "App-A security group ID."
  value       = aws_security_group.app_a.id
}

output "sg_app_b_id" {
  description = "App-B security group ID."
  value       = aws_security_group.app_b.id
}

output "bastion_instance_id" {
  description = "Bastion EC2 instance ID."
  value       = aws_instance.bastion.id
}

output "app_a_instance_id" {
  description = "App-A EC2 instance ID."
  value       = aws_instance.app_a.id
}

output "app_b_instance_id" {
  description = "App-B EC2 instance ID."
  value       = aws_instance.app_b.id
}

output "bastion_private_ip" {
  description = "Bastion private IPv4."
  value       = aws_instance.bastion.private_ip
}

output "app_a_private_ip" {
  description = "App-A private IPv4."
  value       = aws_instance.app_a.private_ip
}

output "app_b_private_ip" {
  description = "App-B private IPv4."
  value       = aws_instance.app_b.private_ip
}

output "bastion_public_ip" {
  description = "Bastion public IPv4."
  value       = aws_instance.bastion.public_ip
}

output "peering_enabled" {
  description = "Whether VPC peering was enabled."
  value       = var.enable_peering
}

output "peering_id" {
  description = "VPC peering connection ID (null if disabled)."
  value       = var.enable_peering ? aws_vpc_peering_connection.peer[0].id : null
}

output "ssh_config_snippet" {
  description = "SSH config snippet for the bastion and private instances."
  value       = <<-EOT
    Host ewb-bastion
        HostName ${aws_instance.bastion.public_ip}
        User ec2-user
        IdentityFile ~/.ssh/${var.key_name}.pem
        IdentitiesOnly yes

    Host ewb-app-a
        HostName ${var.app_a_ip}
        User ec2-user
        IdentityFile ~/.ssh/${var.key_name}.pem
        IdentitiesOnly yes
        ProxyJump ewb-bastion

    Host ewb-app-b
        HostName ${var.app_b_ip}
        User ec2-user
        IdentityFile ~/.ssh/${var.key_name}.pem
        IdentitiesOnly yes
        ProxyJump ewb-bastion
  EOT
}
