resource "aws_subnet" "public_a" {
  vpc_id                  = aws_vpc.vpc_a.id
  cidr_block              = var.public_subnet_cidr
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false

  tags = {
    Name  = local.public_subnet
    Owner = var.student_name
  }
}

resource "aws_subnet" "private_a" {
  vpc_id                  = aws_vpc.vpc_a.id
  cidr_block              = var.private_a_cidr
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false

  tags = {
    Name  = local.private_a_subnet
    Owner = var.student_name
  }
}

resource "aws_subnet" "private_b" {
  vpc_id                  = aws_vpc.vpc_b.id
  cidr_block              = var.private_b_cidr
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false

  tags = {
    Name  = local.private_b_subnet
    Owner = var.student_name
  }
}
