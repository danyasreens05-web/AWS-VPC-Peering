resource "aws_internet_gateway" "igw_a" {
  vpc_id = aws_vpc.vpc_a.id

  tags = {
    Name  = local.igw_name
    Owner = var.student_name
  }
}
